"""Exercise only the previously open PF-09 flows in native Obsidian 1.15.1.

Use the verified official ARM64 archive/extraction and scratch-only Playwright
venv from PF-13. Requires the safe build and a fresh $TMPDIR/pf13-onboarding.*.
This driver reuses the already recorded floating-host launch/quit helper.
"""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

from playwright.sync_api import expect

sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / '2026-12-02_pf13-runner-close-native'))
from native_close import (ARCHIVE, ARCHIVE_SHA, HOST, LOCALE, REPO, TMP,
                          assets, dump, host, sha)

FIRST = LOCALE['firstRun']
SETTINGS = LOCALE['settings']
LOCAL_REGISTRY = 'https://127.0.0.1:1'
DEMO_NOTE = 'Protocol Former demo.md'
DEMO_FILE = 'Protocol Former demo.rp.json'
DEMO_ID = 'protocol-former-synthetic-demo-v1'
DEMO_PROMPT = 'Add demo text to the note?'
DEMO_ANSWER = 'Insert example'
DEMO_OUTPUT = 'Demo text inserted. This is not a medical report.'
CASES = ('note-collision', 'note-picker-escape', 'note-picker-enter',
         'missing-folder-settings-retry', 'offline-explicit-first-output',
         'configured-direct-picker', 'protocol-collision')


def content_tree(vault):
    return {f.relative_to(vault).as_posix(): sha(f) for f in sorted(vault.rglob('*'))
            if f.is_file() and f.relative_to(vault).parts[0] != '.obsidian'}


def prepare(root):
    assert root.parent == TMP and root.name.startswith('pf13-onboarding.')
    assert root.is_dir() and not any(root.iterdir()), 'Require a fresh scratch root'
    assert root == root.resolve() and HOST.is_file() and sha(ARCHIVE) == ARCHIVE_SHA
    run = root.name.partition('.')[2].lower()
    assert re.fullmatch('[a-z0-9]+', run)
    workspace = root / 'floating'
    vault = workspace / 'vault'
    plugin = vault / '.obsidian/plugins/radiprotocol'
    for path in (workspace / 'home', workspace / 'config/obsidian', workspace / 'cache', plugin):
        path.mkdir(parents=True, exist_ok=False)
    built = assets(REPO)
    for name in built:
        shutil.copyfile(REPO / name, plugin / name)
    assert assets(plugin) == built
    dump(workspace / 'config/obsidian/obsidian.json', {
        'vaults': {f'pf13-onboarding-{run}': {'path': str(vault), 'ts': int(time.time()*1000), 'open': True}},
        'updateDisabled': True,
    })
    dump(vault / '.obsidian/app.json', {'settingsPopoutWindow': False})
    dump(vault / '.obsidian/core-plugins.json', [])
    dump(vault / '.obsidian/community-plugins.json', [])
    dump(plugin / 'data.json', {'protocolFolderPath': '', 'snippetFolderPath': 'Snippets',
                               'locale': 'en', 'libraryRegistryUrl': LOCAL_REGISTRY,
                               'textExpansionEnabled': False, 'textExpansionPhrases': [],
                               'useSidebarRunner': False})
    commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=REPO, text=True).strip()
    dump(root / 'identity.json', {'run': run, 'commit': commit, 'assets': built,
                                  'archiveSha256': ARCHIVE_SHA, 'vault': str(vault),
                                  'cases': CASES, 'registry': LOCAL_REGISTRY})
    return workspace, vault, plugin / 'data.json', run, built


def matrix(root, vault, settings_path, run, context, page, ledger, ax):
    target = f'PF13 Onboarding Target {run}.md'
    decoy = f'PF13 Onboarding Other {run}.md'
    folder = f'Offline Protocols {run}'
    collision_root = f'Collision Protocols {run}'
    protocol = f'{folder}/{DEMO_FILE}'
    collision = f'{collision_root}/{DEMO_FILE}'
    expected = {target: f'SYNTHETIC ONBOARDING TARGET {run}\n',
                decoy: f'SYNTHETIC ONBOARDING OTHER {run}\n',
                DEMO_NOTE: f'SYNTHETIC UNRELATED DEMO-NAMED NOTE {run}\n'}
    settings_initial = settings_path.read_bytes()
    assert json.loads(settings_initial)['protocolFolderPath'] == ''
    assert content_tree(vault) == {}
    fixtures = {'target': target, 'decoy': decoy, 'demoNote': DEMO_NOTE,
                'initialContents': expected.copy(), 'protocol': protocol, 'collision': collision,
                'firstOutput': DEMO_OUTPUT}
    dump(root / 'fixture.json', fixtures)

    def seed(files):
        page.evaluate('''async ({files,root})=>{
          const a=app.vault;
          if(a.adapter.basePath!==root) throw Error('Wrong vault');
          for(const [path,text] of Object.entries(files)) {
            const folder=path.includes('/')?path.split('/')[0]:null;
            if(folder&&!a.getAbstractFileByPath(folder)) await a.createFolder(folder);
            if(a.getAbstractFileByPath(path)||await a.adapter.exists(path)) throw Error('Refuse overwrite: '+path);
            await a.create(path,text);
          }
        }''', dict(files=files, root=str(vault)))

    def state():
        return page.evaluate('''() => {const w=app.workspace,p=app.plugins.plugins.radiprotocol;
          return {active:w.getActiveFile()?.path??null, folder:p.settings.protocolFolderPath,
            wizard:!!p.protocolStartModal, pick:!!p.pickerModal, runners:[...p.inlineRunners.keys()],
            library:w.getLeavesOfType('radiprotocol-library').length,
            buffers:w.getLeavesOfType('markdown').filter(l=>!!l.view.file&&!!l.view.editor).map(l=>({path:l.view.file.path,text:l.view.editor.getValue()}))};
        }''')

    probe = '''url=>{
      const p=app.plugins.plugins.radiprotocol,c=p.registryClient;
      if(JSON.stringify(c.baseUrls)!==JSON.stringify([url])||typeof c.requestUrl!=='function') throw Error('Unexpected registry');
      const h=window.__pf13Onboarding;
      if(!h.guards.some(g=>g.client===c)) {
        const original=c.requestUrl;
        c.requestUrl=req=>{h.transport.push({url:req.url,method:req.method});throw Error('Network disabled for onboarding acceptance');};
        h.guards.push({client:c,original});
      }
      return h.guards.length;
    }'''
    seed(expected)
    await_tree = content_tree(vault)
    dump(root / 'initial-tree.json', await_tree)
    assert state()['active'] is None
    page.evaluate('''() => {window.__pf13Onboarding={guards:[],transport:[],keys:[],events:[]};
      window.addEventListener('keydown', e=>{
        if(e.target?.matches('.prompt-input')&&['Escape','Enter'].includes(e.key))
          window.__pf13Onboarding.keys.push({key:e.key,trusted:e.isTrusted});
      },true);
    }''')
    cdp = context.new_cdp_session(page)
    cdp.send('Network.enable')
    cdp.send('Network.emulateNetworkConditions', {'offline': True, 'latency': 0,
                                                  'downloadThroughput': 0, 'uploadThroughput': 0})
    page.wait_for_function('navigator.onLine === false')
    assert page.evaluate(probe, LOCAL_REGISTRY) == 1
    issues = []
    page.on('pageerror', lambda error: issues.append(str(error)))
    network = []
    cdp.on('Network.requestWillBeSent', lambda event: network.append(event['request']['url'])
           if event['request']['url'].startswith(('http://', 'https://')) else None)
    modal = page.locator('.modal:visible').filter(has=page.get_by_text(FIRST['title'], exact=True))
    prompt = page.locator('.prompt:visible')
    field = prompt.locator('.prompt-input')
    runner = page.locator('.rp-runner-session-root:visible')
    menu = page.locator('.rp-plugin-menu-view')

    def wizard(message, keys):
        expect(modal.get_by_text(FIRST[message], exact=True)).to_be_visible()
        expect(modal.locator('.modal-button-container button')).to_have_text([FIRST[k] for k in keys])

    def action(key):
        return modal.get_by_role('button', name=FIRST[key], exact=True)

    def launch_run():
        menu.get_by_role('button', name=LOCALE['pluginMenu']['runProtocol'], exact=True).click()

    def open_demo():
        menu.get_by_role('button', name=FIRST['demo'], exact=True).click()
        wizard('demoHelp', ('demo', 'retry', 'createProtocol', 'settings', 'library'))

    def capture(name):
        path = root / (name + '.png')
        assert not path.exists()
        page.screenshot(path=path)
        ax.writestr(name + '.json', json.dumps(cdp.send('Accessibility.getFullAXTree'), ensure_ascii=False))

    def record(case, **detail):
        assert case == CASES[len(done)]
        live = state()
        actual = content_tree(vault)
        for path, text in expected.items():
            assert (vault / path).read_bytes() == text.encode(), path
        assert actual == {k: hashlib.sha256(v.encode()).hexdigest() for k,v in expected.items()}, actual
        assert all(expected[x['path']] == x['text'] for x in live['buffers']), live
        guards = page.evaluate('''() => {const h=window.__pf13Onboarding;
          return {offline:!navigator.onLine, attempts:h.transport, clients:h.guards.length};}''')
        assert guards['offline'] and not guards['attempts'] and not network and not issues, (guards, network, issues)
        assert not live['library'], live
        line = json.dumps(dict(case=case, verdict='PASS', tree=actual, state=live,
                               rendererHttp=network, transport=guards, **detail), ensure_ascii=False, sort_keys=True)
        ledger.write(line+'\n'); ledger.flush()
        print(line, flush=True)
        done.append(case)

    done = []
    launch_run()
    wizard('noTarget', ('chooseNote', 'demoNote'))
    assert content_tree(vault) == await_tree and settings_path.read_bytes() == settings_initial
    action('demoNote').click()
    expect(modal.get_by_role('alert')).to_have_text(FIRST['failed'])
    expect(action('chooseNote')).to_be_enabled()
    assert state()['active'] is None and not state()['runners']
    capture('note-collision')
    record('note-collision', preserved=DEMO_NOTE)

    def choose_target_prepare():
        action('chooseNote').click()
        expect(field).to_be_focused()
        assert field.evaluate('el=>el.isActiveElement()')
        expect(field).to_have_attribute('placeholder', FIRST['chooseNote'])
        expect(action('demoNote')).to_be_disabled()
        field.fill(f'target {run}')
        expect(prompt.locator('.suggestion-item:not(.mod-empty)')).to_have_text(target)
        page.evaluate('''() => {
          const h=window.__pf13Onboarding,p=app.plugins.plugins.radiprotocol.protocolStartModal.child;
          if(!p) throw Error('Missing native child');
          h.keys=[];h.events=[];
          for(const name of ['onClose','onChooseSuggestion']) {
            const f=p[name];
            p[name]=function(...args) {h.events.push(name);return f.apply(this,args);};
          }
        }''')

    def handoff(expected_key, expected_events):
        report = page.evaluate('''() => {const {keys,events}=window.__pf13Onboarding;return {keys,events};}''')
        assert report == {'keys': [{'key': expected_key, 'trusted': True}], 'events': expected_events}, report
        return report

    choose_target_prepare()
    capture('child-picker')
    field.press('Escape')
    expect(prompt).to_have_count(0)
    wizard('noTarget', ('chooseNote','demoNote'))
    expect(action('demoNote')).to_be_enabled()
    assert state()['active'] is None
    record('note-picker-escape', **handoff('Escape', ['onClose']))

    choose_target_prepare()
    field.press('Enter')
    expect(prompt).to_have_count(0)
    wizard('noFolder', ('settings','retry'))
    assert state()['active'] == target and state()['folder'] == '' and not state()['runners'], state()
    assert settings_path.read_bytes() == settings_initial
    record('note-picker-enter', **handoff('Enter', ['onClose','onChooseSuggestion']))

    action('settings').click()
    page.wait_for_function("app.setting.activeTab?.id === 'radiprotocol'")
    pf_field = page.get_by_role('textbox', name=SETTINGS['protocolFolder'], exact=True)
    expect(pf_field).to_have_value('')
    expect(pf_field).to_be_visible()
    pf_field.fill(folder)
    assert settings_path.read_bytes() == settings_initial
    page.get_by_role('button', name=SETTINGS['storageApply'], exact=True).click()
    expect(page.get_by_text(SETTINGS['storageApplied'], exact=True)).to_be_visible()
    assert state()['folder'] == json.loads(settings_path.read_bytes())['protocolFolderPath'] == folder
    assert not (vault / folder).exists(), 'Apply unexpectedly created directory'
    assert page.evaluate(probe, LOCAL_REGISTRY) == 2
    page.keyboard.press('Escape')
    expect(pf_field).to_have_count(0)
    wizard('noFolder', ('settings','retry'))
    action('retry').click()
    wizard('emptyFolder', ('demo','retry','createProtocol','settings','library'))
    assert state()['active'] == target and not (vault / folder).exists() and not state()['runners']
    capture('empty-folder-before-opt-in')
    record('missing-folder-settings-retry', applied=folder, settingsSha256=sha(settings_path))

    action('demo').click()
    expect(modal).to_have_count(0)
    expect(runner.get_by_text(DEMO_PROMPT, exact=True)).to_be_visible()
    demo_bytes = (vault / protocol).read_bytes()
    doc = json.loads(demo_bytes)
    assert doc['id'] == DEMO_ID and [n['kind'] for n in doc['nodes']] == ['start','question','answer']
    expected[protocol] = demo_bytes.decode()
    assert (vault / target).read_bytes() == expected[target].encode()
    assert state()['runners'] == [f'{protocol}#{target}']
    answer = runner.locator('button.rp-answer-btn').filter(has_text=DEMO_ANSWER)
    expect(answer).to_have_count(1)
    capture('offline-demo-answer')
    answer.click()
    expect(runner).to_have_count(0)
    expected[target] += DEMO_OUTPUT
    capture('offline-first-output')
    record('offline-explicit-first-output', output=expected[target], selectedProtocol=protocol)

    # Setup only: activate an unrelated existing synthetic note; Run is still a real menu click.
    page.evaluate('''async ({path,root})=>{const a=app.vault,w=app.workspace;
      if(a.adapter.basePath!==root) throw Error('Wrong vault');
      const f=a.getAbstractFileByPath(path); const leaf=w.getLeaf(false);
      await leaf.openFile(f,{active:true});w.setActiveLeaf(leaf,{focus:true});
      if(w.getActiveFile()!==f) throw Error('Wrong active note');
    }''', dict(path=decoy, root=str(vault)))
    launch_run()
    expect(field).to_be_focused()
    expect(prompt.locator('.suggestion-item:not(.mod-empty) small')).to_have_text(protocol)
    expect(modal).to_have_count(0)
    assert state()['pick'] and not state()['wizard'] and not state()['runners']
    capture('configured-direct-picker')
    page.evaluate('window.__pf13Onboarding.keys=[]')
    field.press('Enter')
    expect(prompt).to_have_count(0)
    expect(runner.get_by_text(DEMO_PROMPT, exact=True)).to_be_visible()
    selected = state()['runners']
    assert selected == [f'{protocol}#{decoy}'], selected
    runner.locator('.rp-runner-session-close-btn').click()
    expect(runner).to_have_count(0)
    assert not state()['runners']
    keys = page.evaluate('window.__pf13Onboarding.keys')
    assert keys == [{'key':'Enter','trusted':True}], keys
    record('configured-direct-picker', keys=keys, selected=selected, wizardSkipped=True)

    # Setup only: isolated second root, valid unrelated doc at the fixed demo name.
    doc['id'] = f'pf13-onboarding-unrelated-{run}'
    doc['title'] = f'Synthetic unrelated protocol {run}'
    expected[collision] = json.dumps(doc, ensure_ascii=False, indent=2)+'\n'
    seed({collision:expected[collision]})
    page.evaluate('''async ({root,folder})=>{
      if(app.vault.adapter.basePath!==root) throw Error('Wrong vault');
      const p=app.plugins.plugins.radiprotocol;
      await p.saveStoragePaths({protocolFolderPath:folder,snippetFolderPath:p.settings.snippetFolderPath});
      await p.rebuildLibraryServices();
    }''', dict(root=str(vault), folder=collision_root))
    assert page.evaluate(probe, LOCAL_REGISTRY) == 3
    assert json.loads(settings_path.read_bytes())['protocolFolderPath'] == collision_root
    open_demo()
    action('demo').click()
    expect(modal.get_by_role('alert')).to_have_text(FIRST['failed'])
    expect(action('demo')).to_be_enabled()
    expect(runner).to_have_count(0)
    assert state()['wizard'] and not state()['runners']
    capture('protocol-collision')
    record('protocol-collision', preserved=collision, unrelatedId=doc['id'])

    assert tuple(done) == CASES
    page.keyboard.press('Escape')
    expect(modal).to_have_count(0)
    assert not state()['wizard']
    dump(root / 'final-tree.json', content_tree(vault))
    dump(root / 'transport.json', {'mode':'Chromium CDP offline plus fail-closed synthetic registry transport',
                                  'guardedClients':page.evaluate('window.__pf13Onboarding.guards.length'),
                                  'rendererHttp':network,'registryAttempts':page.evaluate('window.__pf13Onboarding.transport'),
                                  'pageErrors':issues})
    with (root / 'final-settings.json').open('xb') as f:
        f.write(settings_path.read_bytes())
    with (root / 'first-output.md').open('xb') as f:
        f.write((vault / target).read_bytes())
    with (root / 'created-demo.json').open('xb') as f:
        f.write((vault / protocol).read_bytes())
    with (root / 'collision-original.json').open('xb') as f:
        f.write((vault / collision).read_bytes())
    page.evaluate('''() => {
      for (const {client,original} of window.__pf13Onboarding.guards) client.requestUrl = original;
    }''')
    return sha(settings_path)


def main(root):
    workspace, vault, settings, run, built = prepare(root)
    with host(workspace, vault, built, 'fresh') as (context,page,_proc), \
            (root/'results.jsonl').open('x') as ledger, \
            zipfile.ZipFile(root/'raw-ax.zip','x',compression=zipfile.ZIP_DEFLATED) as ax:
        settings_sha = matrix(root, vault, settings, run, context, page, ledger, ax)
        assert assets(settings.parent) == built == assets(REPO)
    actual = content_tree(vault)
    assert actual == json.loads((root/'final-tree.json').read_text())
    assert sha(settings) == settings_sha
    dump(root / 'post-quit.json', {'tree':actual,'settingsSha256':settings_sha,
                                  'installedAssets':assets(settings.parent)})


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('root', type=Path)
    main(cli.parse_args().root.resolve())
