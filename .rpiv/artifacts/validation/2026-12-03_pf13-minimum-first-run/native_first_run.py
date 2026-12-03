"""PF-13 first run in an empty synthetic Obsidian 1.7.4 vault (Linux ARM64)."""
import argparse
import hashlib
import json
import os
import select
import shutil
import subprocess
import sys
import time
import urllib.request
from contextlib import contextmanager, suppress
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

from playwright.sync_api import Error as PlaywrightError, expect, sync_playwright

sys.dont_write_bytecode = True
REPO = Path(subprocess.check_output(['git', 'rev-parse', '--show-toplevel'], text=True).strip())
sys.path.insert(0, str(REPO/'.rpiv/artifacts/validation/2026-12-03_pf13-public-minimum'))
from native_public_floor import (ARCHIVE_HASH, ASAR_HASH, ENDPOINT, HOST_HASH, TMP,
                                 VERSION, assets, dump, install_plugin, port_free,
                                 suite, verify_host)

FIRST = suite.LOCALE['firstRun']
NOTE = 'Protocol Former demo.md'
MARKER = '<!-- protocol-former-synthetic-demo-v1 -->\n\n'
DEMO_ID = 'protocol-former-synthetic-demo-v1'
PROTOCOL = 'Protocols/Protocol Former demo.rp.json'
RESULT = 'Demo text inserted. This is not a medical report.'
REGISTRY_OVERRIDE = 'http://127.0.0.1:1'  # Deliberately invalid: must fail closed.
CASES = ('empty-escape-no-writes', 'explicit-demo-note-only', 'explicit-demo-protocol-before-answer',
         'offline-first-result-keyboard', 'protocol-collision', 'note-collision')
CHECK_ROOT = 'path=>window.app?.vault?.adapter?.basePath===path'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def snapshot(vault):
    return {f.relative_to(vault).as_posix(): f.read_bytes() for f in sorted(vault.rglob('*'))
            if f.is_file() and f.relative_to(vault).parts[0] != '.obsidian'}


def hash_tree(tree):
    return {name: digest(data) for name, data in tree.items()}


def prepare(out):
    vault = out/'vault'
    plugin = vault/'.obsidian/plugins/radiprotocol'
    for path in (out/'home', out/'config/obsidian', out/'cache', plugin):
        path.mkdir(parents=True, exist_ok=False)
    built = assets(REPO)
    for name in built:
        shutil.copyfile(REPO/name, plugin/name)
    assert built == assets(plugin)
    manifest = json.loads((plugin/'manifest.json').read_text())
    assert manifest['minAppVersion'] == VERSION and manifest['id'] == 'radiprotocol'
    dump(out/'config/obsidian/obsidian.json', {'vaults': {out.name: {
        'path': str(vault), 'ts': int(time.time()*1000), 'open': True}}, 'updateDisabled': True})
    dump(vault/'.obsidian/app.json', {'settingsPopoutWindow': False})
    dump(vault/'.obsidian/core-plugins.json', [])
    dump(vault/'.obsidian/community-plugins.json', [])
    # All settings except the network safety override are the plugin's defaults.
    dump(plugin/'data.json', {'libraryRegistryUrl': REGISTRY_OVERRIDE})
    assert snapshot(vault) == {} and not (vault/'Protocols').exists() and not (vault/'Snippets').exists()
    return vault, plugin, built


def owned_members(pgid):
    members = []
    for p in Path('/proc').glob('[0-9]*/stat'):
        with suppress(FileNotFoundError, ProcessLookupError, PermissionError):
            state, _, group, *_ = p.read_text().rsplit(')', 1)[1].split()
            if int(group) == pgid:
                members.append({'pid': int(p.parent.name), 'state': state})
    return members


@contextmanager
def live(out, vault, host, verified):
    port_free()
    cmd = [str(host), '--user-data-dir='+str(out/'config/obsidian'),
           '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=9233', '--disable-gpu',
           '--no-first-run', '--no-proxy-server',
           '--host-resolver-rules=EXCLUDE 127.0.0.1, EXCLUDE localhost, MAP * ~NOTFOUND']
    rfd, wfd = os.pipe()
    proc, complete, errors, requests = None, False, [], []
    with (out/'xvfb.log').open('x') as xlog, (out/'obsidian.log').open('x') as log:
        x = subprocess.Popen(['Xvfb', '-displayfd', str(wfd), '-screen', '0', '1280x900x24', '-nolisten', 'tcp'],
                             pass_fds=(wfd,), stdout=xlog, stderr=subprocess.STDOUT)
        os.close(wfd)
        try:
            try:
                assert select.select([rfd], [], [], 10)[0], 'No private Xvfb display'
                display = os.read(rfd, 100).decode().strip()
            finally:
                os.close(rfd)
            assert display.isdigit(), display
            env = {**os.environ, 'HOME': str(out/'home'), 'XDG_CONFIG_HOME': str(out/'config'),
                   'XDG_CACHE_HOME': str(out/'cache'), 'DISPLAY': ':'+display}
            proc = subprocess.Popen(cmd, env=env, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
            dump(out/'launch.json', dict(run=out.name, source=subprocess.check_output(['git', 'rev-parse', 'HEAD'], text=True).strip(),
                 vault=str(vault), command=cmd, assets=verified, arch=os.uname().machine, archiveSha=ARCHIVE_HASH,
                 executableSha=HOST_HASH, asarSha=ASAR_HASH, pid=proc.pid, xvfb=x.pid, display=display))
            opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
            deadline = time.monotonic()+26
            while time.monotonic() < deadline:
                assert proc.poll() is None, proc.returncode
                try:
                    with opener.open(ENDPOINT+'/json/version', timeout=1) as response:
                        cdp_info = json.load(response)
                    break
                except OSError:
                    time.sleep(.15)
            else:
                raise RuntimeError('No isolated CDP')
            with sync_playwright() as pw:
                browser = pw.chromium.connect_over_cdp(ENDPOINT, timeout=8000)
                context, = browser.contexts
                for _ in range(120):
                    page = next((p for p in context.pages if p.url.startswith('app://obsidian.md/index.html')), None)
                    if page:
                        break
                    time.sleep(.15)
                assert page is not None, [p.url for p in context.pages]
                page.set_default_timeout(6000)
                page.on('pageerror', lambda e: errors.append(str(e)))
                cdp = context.new_cdp_session(page)
                cdp.on('Network.requestWillBeSent', lambda event: requests.append(event['request']['url'])
                       if event['request']['url'].startswith(('http://', 'https://')) else None)
                cdp.send('Network.enable')
                cdp.send('Network.emulateNetworkConditions', dict(offline=True, latency=0,
                         downloadThroughput=0, uploadThroughput=0))
                try:
                    page.wait_for_function('navigator.onLine===false')
                    install_plugin(page, vault)
                    proof = page.evaluate('''() => {const p=app.plugins.plugins.radiprotocol; return {
                       title:document.title,vault:app.vault.adapter.basePath,electron:process.versions.electron,
                       chrome:process.versions.chrome,plugins:Object.keys(app.plugins.plugins), registry:p.registryClient.baseUrls,
                       online:navigator.onLine,theme:document.body.classList.contains('theme-dark')?'dark':'light',
                       locale:p.settings.locale,sidebar:p.settings.useSidebarRunner, protocolRoot:p.settings.protocolFolderPath,
                       snippetRoot:p.settings.snippetFolderPath};}''')
                    assert proof['vault'] == str(vault) and proof['registry'] == [] and not proof['online'], proof
                    assert (proof['locale'], proof['sidebar'], proof['protocolRoot'], proof['snippetRoot']) == ('en', False, 'Protocols', 'Snippets')
                    dump(out/'host.json', {**proof, 'cdp': cdp_info})
                    yield page, cdp
                    assert not (errors or requests), (errors, requests)
                    complete = True
                except BaseException:
                    with suppress(PlaywrightError):
                        page.screenshot(path=out/'failure.png', timeout=3500)
                        dump(out/'failure-dom.json', page.evaluate('''() => ({title:document.title,active:document.activeElement?.outerHTML.slice(0,800),body:document.body.innerText.slice(-4000)})'''))
                    raise
                finally:
                    dump(out/'renderer.json', {'pageErrors': errors, 'httpRequests': requests})
                    if not page.is_closed() and page.evaluate(CHECK_ROOT, str(vault)):
                        try:
                            page.evaluate('() => {require("@electron/remote").app.quit();}')
                        except PlaywrightError as error:
                            if 'closed' not in str(error).lower():
                                raise
            proc.wait(timeout=15)
        finally:
            if proc and proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=15)
            x.terminate()
            x.wait(timeout=15)
            port_free()
            members = owned_members(proc.pid) if proc else []
            gone = not any(Path(f'/proc/{p.pid}').exists() for p in (proc, x) if p)
            dump(out/'exit.json', dict(hostExit=proc.returncode if proc else None, cdpFree=True,
                 parentPidsGone=gone, processGroupMembers=members, actionsCompleted=complete))
            assert gone and not [m for m in members if m['state'] != 'Z'] and (not complete or proc.returncode == 0)


def exercise(out, vault, page, cdp, ledger, ax, bytes_zip):
    modal = page.locator('.modal:visible').filter(has=page.get_by_text(FIRST['title'], exact=True))
    runner = page.locator('.rp-inline-runner-container:visible')
    menu = page.locator('.rp-plugin-menu-view')
    run = menu.get_by_role('button', name=suite.LOCALE['pluginMenu']['runProtocol'], exact=True)
    demo_menu = menu.get_by_role('button', name=FIRST['demo'], exact=True)
    steps = []

    page.evaluate('''root=>{
      if(app.vault.adapter.basePath!==root) throw Error('Wrong vault');
      const p=app.plugins.plugins.radiprotocol, c=p.registryClient;
      if(c.baseUrls.length || typeof c.requestUrl!=='function') throw Error('Unsafe registry client');
      window.__pf13FirstRun={c, original:c.requestUrl, attempts:[], keys:[]};
      c.requestUrl=req=>{window.__pf13FirstRun.attempts.push({url:req.url,method:req.method}); throw Error('Offline test');};
      window.addEventListener('keydown',e=>{
        if(['Escape','Enter'].includes(e.key)) window.__pf13FirstRun.keys.push(
          {key:e.key,trusted:e.isTrusted,answer:e.target?.matches('button.rp-answer-btn')===true});
      },true);
    }''', str(vault))

    def state():
        live_state = page.evaluate('''() => {const w=app.workspace,p=app.plugins.plugins.radiprotocol,h=window.__pf13FirstRun;
          return {vault:app.vault.adapter.basePath,active:w.getActiveFile()?.path??null,
            wizard:!!p.protocolStartModal,picker:!!p.pickerModal,
            runners:[...p.inlineRunners.values()].map(x=>[x.getCanvasFilePath(),x.getTargetNote().path]),
            registry:p.registryClient.baseUrls,sameClient:h.c===p.registryClient,attempts:h.attempts,offline:!navigator.onLine,
            library:w.getLeavesOfType('radiprotocol-library').length,
            buffers:w.getLeavesOfType('markdown').filter(l=>!!l.view.file&&!!l.view.editor).map(l=>({path:l.view.file.path,text:l.view.editor.getValue()}))};
        }''')
        assert live_state.pop('vault') == str(vault)
        assert live_state['offline'] and live_state['sameClient'] and not (live_state['registry'] or live_state['attempts'] or live_state['library'])
        return live_state

    def check(expected):
        assert snapshot(vault) == expected, hash_tree(snapshot(vault))
        s = state()
        for b in s['buffers']:
            assert b['text'].encode() == expected[b['path']]
        return s

    def action(key):
        return modal.get_by_role('button', name=FIRST[key], exact=True)

    def wizard(msg, keys):
        expect(modal.get_by_text(FIRST[msg], exact=True)).to_be_visible()
        expect(modal.locator('.modal-button-container button')).to_have_text([FIRST[k] for k in keys])

    def capture(stem):
        page.screenshot(path=out/(stem+'.png'))
        ax.writestr(stem+'.json', json.dumps(cdp.send('Accessibility.getFullAXTree'), ensure_ascii=False))

    def record(case, expected, **detail):
        assert case == CASES[len(steps)]
        s = check(expected)
        line = json.dumps(dict(case=case, verdict='PASS', tree=hash_tree(expected), state=s, **detail),
                          ensure_ascii=False, sort_keys=True)
        ledger.write(line+'\n'); ledger.flush()
        print(line, flush=True)
        steps.append(case)

    initial = check({})
    assert initial['active'] is None and not initial['wizard'] and not initial['runners']
    assert not (vault/'Protocols').exists() and not (vault/'Snippets').exists()
    run.click()
    wizard('noTarget', ('chooseNote', 'demoNote'))
    check({})
    capture('empty-before-opt-in')
    page.keyboard.press('Escape')
    expect(modal).to_have_count(0)
    keys = page.evaluate('window.__pf13FirstRun.keys.splice(0)')
    assert keys == [{'key': 'Escape', 'trusted': True, 'answer': False}], keys
    assert not state()['wizard'] and not (vault/'Protocols').exists()
    record(CASES[0], {}, keys=keys, absentRoots=['Protocols', 'Snippets'])

    run.click()
    wizard('noTarget', ('chooseNote', 'demoNote'))
    action('demoNote').click()
    wizard('emptyFolder', ('demo', 'retry', 'createProtocol', 'settings', 'library'))
    created = {NOTE: MARKER.encode()}
    s = check(created)
    assert s['active'] == NOTE and not s['runners'] and s['buffers'] == [{'path': NOTE, 'text': MARKER}]
    assert not (vault/'Protocols').exists()
    capture('demo-note-before-protocol')
    record(CASES[1], created, noProtocolRoot=True)
    bytes_zip.writestr('before-answer/'+NOTE, created[NOTE])

    action('demo').click()
    expect(modal).to_have_count(0)
    expect(runner.get_by_text('Add demo text to the note?', exact=True)).to_be_visible()
    created[PROTOCOL] = (vault/PROTOCOL).read_bytes()
    doc = json.loads(created[PROTOCOL])
    assert doc['id'] == DEMO_ID and [n['kind'] for n in doc['nodes']] == ['start', 'question', 'answer']
    assert check(created)['runners'] == [[PROTOCOL, NOTE]]
    answer = runner.locator('button.rp-answer-btn').filter(has_text='Insert example')
    expect(answer).to_have_count(1)
    capture('demo-answer-before-write')
    record(CASES[2], created, demoDocumentId=doc['id'])
    bytes_zip.writestr('before-answer/'+PROTOCOL, created[PROTOCOL])

    answer.focus()
    expect(answer).to_be_focused()
    page.keyboard.press('Enter')
    expect(runner).to_have_count(0)
    keys = page.evaluate('window.__pf13FirstRun.keys.splice(0)')
    assert keys == [{'key': 'Enter', 'trusted': True, 'answer': True}], keys
    created[NOTE] = (MARKER+RESULT).encode()
    assert check(created)['buffers'] == [{'path': NOTE, 'text': MARKER+RESULT}]
    bytes_zip.writestr('after-answer/'+NOTE, created[NOTE])
    capture('offline-first-result')
    record(CASES[3], created, keys=keys, output=RESULT)

    # Fixture setup only: park the real demo, then create an unrelated valid
    # protocol at the exact same path. Neither operation can overwrite a file.
    suffix = out.name.partition('.')[2].lower()
    parked_protocol = f'Protocols/Retained demo {suffix}.rp.json'
    parked_note = f'Retained demo {suffix}.md'
    doc['id'] = 'pf13-unrelated-'+suffix
    doc['title'] = 'Unrelated synthetic protocol '+suffix
    collision_protocol = json.dumps(doc, ensure_ascii=False, indent=2)+'\n'
    collision_note = 'Unrelated synthetic note '+suffix+'\n'
    dump(out/'fixtures.json', dict(parkedNote=parked_note, parkedProtocol=parked_protocol,
                                   collisionProtocolId=doc['id']))

    def park_and_collide(original, parked, text):
        page.evaluate('''async ({root,original,parked,text})=>{
          const a=app.vault, w=app.workspace;
          if(a.adapter.basePath!==root || a.getAbstractFileByPath(parked) || await a.adapter.exists(parked)) throw Error('Unsafe fixture target');
          const f=a.getAbstractFileByPath(original);
          if(!f || (original.endsWith('.md') && w.getActiveFile()!==f)) throw Error('Wrong fixture source');
          await a.rename(f,parked);
          if(a.getAbstractFileByPath(original)||await a.adapter.exists(original)) throw Error('Refuse overwrite');
          await a.create(original,text);
          if(original.endsWith('.md')) {
            for(const l of w.getLeavesOfType('markdown').filter(l=>l.view.file===f)) l.detach();
          }
        }''', dict(root=str(vault), original=original, parked=parked, text=text))
        created[parked] = created[original]
        created[original] = text.encode()
        check(created)
        bytes_zip.writestr('collision-before/'+original, created[original])

    park_and_collide(PROTOCOL, parked_protocol, collision_protocol)
    demo_menu.click()
    wizard('demoHelp', ('demo', 'retry', 'createProtocol', 'settings', 'library'))
    action('demo').click()
    expect(modal.get_by_role('alert')).to_have_text(FIRST['failed'])
    expect(action('demo')).to_be_enabled()
    assert check(created)['active'] == NOTE and not state()['runners']
    expect(runner).to_have_count(0)
    capture('protocol-collision')
    record(CASES[4], created, preserved=PROTOCOL, unrelatedId=doc['id'])
    page.keyboard.press('Escape')
    expect(modal).to_have_count(0)

    park_and_collide(NOTE, parked_note, collision_note)
    assert state()['active'] is None
    run.click()
    wizard('noTarget', ('chooseNote', 'demoNote'))
    action('demoNote').click()
    expect(modal.get_by_role('alert')).to_have_text(FIRST['failed'])
    expect(action('chooseNote')).to_be_enabled()
    assert check(created)['active'] is None and not state()['runners']
    capture('note-collision')
    record(CASES[5], created, preserved=NOTE)
    page.keyboard.press('Escape')
    expect(modal).to_have_count(0)
    assert not state()['wizard'] and not (vault/'Snippets').exists() and steps == list(CASES)
    page.evaluate('''() => {const {c,original}=window.__pf13FirstRun;c.requestUrl=original;}''')
    return created


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('cache', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    cache, out = args.cache.resolve(), args.output.resolve()
    assert cache.parent == TMP and cache.name.startswith('pf13-public-floor.')
    assert out.parent == TMP and out.name.startswith('pf13-first-run.') and not any(out.iterdir())
    host = verify_host(cache)
    vault, plugin, built = prepare(out)
    settings = plugin/'data.json'
    settings_before = settings.read_bytes()
    with live(out, vault, host, built) as (page, cdp), (out/'results.jsonl').open('x') as ledger, \
            ZipFile(out/'raw-ax.zip', 'x', ZIP_DEFLATED) as ax, ZipFile(out/'bytes.zip', 'x', ZIP_DEFLATED) as byte_archive:
        expected = exercise(out, vault, page, cdp, ledger, ax, byte_archive)
        assert settings.read_bytes() == settings_before
        assert assets(plugin) == built == assets(REPO)
    assert snapshot(vault) == expected and settings.read_bytes() == settings_before
    assert assets(plugin) == built == assets(REPO)
    with ZipFile(out/'bytes.zip', 'a', ZIP_DEFLATED) as byte_archive:
        for name, data in snapshot(vault).items():
            byte_archive.writestr('after-quit/'+name, data)
        byte_archive.writestr('after-quit/settings.json', settings.read_bytes())
    dump(out/'post-quit.json', dict(tree=hash_tree(snapshot(vault)), settingsSha256=digest(settings.read_bytes()), installedAssets=built))
    rows = [json.loads(line) for line in (out/'results.jsonl').read_text().splitlines()]
    assert tuple(row['case'] for row in rows) == CASES and all(row['verdict']=='PASS' for row in rows)


if __name__ == '__main__':
    main()
