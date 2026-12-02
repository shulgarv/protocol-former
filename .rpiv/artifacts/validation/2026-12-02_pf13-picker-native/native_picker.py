"""Run the scoped PF13 picker matrix in one new Obsidian 1.15.1 vault.

Requires the verified official ARM64 archive/extraction and scratch Playwright
venv documented in the PF13 native setup, plus a completed safe repository build.
Run from the existing venv with a new $TMPDIR/pf13-picker.* directory argument.
"""
import argparse
import hashlib
import json
import os
import platform
import re
import select
import shutil
import socket
import subprocess
import time
import urllib.request
import zipfile
from pathlib import Path

from playwright.sync_api import Error as PlaywrightError, expect, sync_playwright

REPO = Path('/home/hermes/projects/protocol-former')
TMP = Path(os.environ['TMPDIR']).resolve()
CACHE = TMP / 'pf13-native-20261201'
HOST = CACHE / 'host-current/obsidian-1.15.1-arm64/obsidian'
ARCHIVE = CACHE / 'obsidian-1.15.1-arm64.tar.gz'
ARCHIVE_SHA = 'acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70'
PORT = 9233
EDITOR = 'radiprotocol-protocol-editor'
STAMP = '2026-01-01T00:00:00.000Z'
CASES = ('run-partial-cancel', 'run-duplicate-second', 'run-name-only-empty',
         'editor-empty', 'editor-whitespace-enter', 'editor-exact-duplicate-enter',
         'editor-partial-default-enter', 'editor-no-results-cancel-and-create',
         'editor-mixed-explicit-create')


def dump(path, obj):
    with path.open('x') as out:
        out.write(json.dumps(obj, indent=2, ensure_ascii=False) + '\n')


def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()


def assets(where):
    return {name: sha(where/name) for name in ('main.js', 'styles.css', 'manifest.json')}


def bind_free():
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(('127.0.0.1', PORT))


def launch(root, vault):
    assert platform.machine() == 'aarch64'
    assert sha(ARCHIVE) == ARCHIVE_SHA and HOST.is_file()
    bind_free()
    plugin = vault/'.obsidian/plugins/radiprotocol'
    for folder in (root/'home', root/'config/obsidian', root/'cache', plugin):
        folder.mkdir(parents=True, exist_ok=False)
    verified = assets(REPO)
    for name in verified:
        shutil.copyfile(REPO/name, plugin/name)
    assert assets(plugin) == verified
    dump(root/'config/obsidian/obsidian.json', {'vaults': {'pf13-picker': {'path': str(vault), 'ts': int(time.time()*1000), 'open': True}}, 'updateDisabled': True})
    dump(vault/'.obsidian/app.json', {'settingsPopoutWindow': False})
    dump(vault/'.obsidian/core-plugins.json', [])
    dump(vault/'.obsidian/community-plugins.json', [])
    dump(plugin/'data.json', {'protocolFolderPath': 'Protocols', 'snippetFolderPath': 'Snippets', 'locale': 'en', 'libraryRegistryUrl': 'http://127.0.0.1:1', 'textExpansionEnabled': False, 'textExpansionPhrases': [], 'useSidebarRunner': False})
    with (root/'xvfb.log').open('x') as xlog, (root/'obsidian.log').open('x') as log:
        rfd, wfd = os.pipe()
        x = subprocess.Popen(['Xvfb', '-displayfd', str(wfd), '-screen', '0', '1280x900x24', '-nolisten', 'tcp'], pass_fds=(wfd,), stdout=xlog, stderr=subprocess.STDOUT)
        os.close(wfd)
        proc, matrix_complete = None, False
        try:
            try:
                assert select.select([rfd], [], [], 10)[0], 'No private Xvfb display'
                display = os.read(rfd, 100).decode().strip()
            finally:
                os.close(rfd)
            assert display.isdigit(), display
            env = {**os.environ, 'HOME': str(root/'home'), 'XDG_CONFIG_HOME': str(root/'config'), 'XDG_CACHE_HOME': str(root/'cache'), 'DISPLAY': ':'+display}
            args = [str(HOST), '--user-data-dir='+str(root/'config/obsidian'), '--remote-debugging-address=127.0.0.1', f'--remote-debugging-port={PORT}', '--disable-gpu', '--no-first-run', '--no-proxy-server', '--host-resolver-rules=EXCLUDE 127.0.0.1, EXCLUDE localhost, MAP * ~NOTFOUND']
            proc = subprocess.Popen(args, env=env, stdout=log, stderr=subprocess.STDOUT)
            commit = subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=REPO, text=True).strip()
            dump(root/'launch.json', {'vault': str(vault), 'obsidianPid': proc.pid, 'xvfbPid': x.pid, 'display': display, 'archiveSha256': ARCHIVE_SHA, 'assets': verified, 'commit': commit, 'args': args})
            with sync_playwright() as pw:
                endpoint = f'http://127.0.0.1:{PORT}'
                deadline = time.monotonic() + 25
                while time.monotonic() < deadline:
                    assert proc.poll() is None, proc.returncode
                    try:
                        with urllib.request.urlopen(endpoint+'/json/version', timeout=1) as r:
                            host_protocol = json.load(r)
                        break
                    except OSError:
                        time.sleep(.15)
                else:
                    raise RuntimeError('Isolated CDP not ready')
                browser = pw.chromium.connect_over_cdp(endpoint, timeout=8000)
                context, = browser.contexts
                page = None
                for _ in range(150):
                    page = next((p for p in context.pages if p.url.startswith('app://obsidian.md/index.html')), None)
                    if page:
                        break
                    time.sleep(.15)
                assert page is not None, [p.url for p in context.pages]
                page.set_default_timeout(6000)
                page.wait_for_function('(path) => window.app?.vault?.adapter?.basePath === path', arg=str(vault), timeout=20000)
                assert page.title().endswith('Obsidian 1.15.1'), page.title()
                try:
                    page.get_by_role('button', name='Trust author and enable plugins', exact=True).click(timeout=15000)
                    page.evaluate('() => {app.setting.open(); app.setting.openTabById("community-plugins");}')
                    page.locator('.setting-item[data-plugin-id="radiprotocol"] label.checkbox-container').click()
                    page.wait_for_function('!!app.plugins.plugins.radiprotocol?.settingTab')
                    assert page.evaluate('Object.keys(app.plugins.plugins)') == ['radiprotocol']
                    page.evaluate('app.setting.close()')
                    dump(root/'host.json', {**page.evaluate('''() => ({title:document.title, versions:process.versions,
                        vault:app.vault.adapter.basePath, plugins:Object.keys(app.plugins.plugins),
                        theme:document.body.classList.contains('theme-dark')?'dark':'light',
                        viewport:[innerWidth,innerHeight]})'''), 'assets': assets(plugin), 'protocol': host_protocol})
                    matrix(root, vault, context, page)
                    assert assets(plugin) == verified == assets(REPO)
                    matrix_complete = True
                except Exception:
                    if not page.is_closed():
                        page.screenshot(path=root/'failure.png', timeout=3000)
                        dump(root/'failure-dom.json', page.evaluate('''() => ({title:document.title, active:document.activeElement?.outerHTML.slice(0,1000), prompts:[...document.querySelectorAll('.prompt')].map(e=>e.outerHTML), body:document.body.innerText.slice(-2500)})'''))
                    raise
                finally:
                    if not page.is_closed() and page.evaluate('app.vault.adapter.basePath') == str(vault):
                        try:
                            page.evaluate('() => {require("@electron/remote").app.quit();}')
                        except PlaywrightError as error:
                            if 'closed' not in str(error).lower():
                                raise
            proc.wait(timeout=20)
        finally:
            if proc and proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=15)
            x.terminate()
            x.wait(timeout=15)
            pids_gone = not any(Path(f'/proc/{p.pid}').exists() for p in (proc, x) if p)
            bind_free()
            dump(root/'exit.json', {'hostExit': proc.returncode if proc else None, 'cdpFree': True, 'ownedPidsGone': pids_gone, 'matrixComplete': matrix_complete})
            assert pids_gone and (not matrix_complete or proc.returncode == 0)
    if matrix_complete:
        post_quit = tree(vault)
        assert post_quit == json.loads((root/'final-tree.json').read_text())
        dump(root/'post-quit-tree.json', post_quit)


def tree(vault):
    return {str(p.relative_to(vault)): sha(p) for p in sorted(vault.rglob('*'))
            if p.is_file() and not p.relative_to(vault).parts[0].startswith('.')}


def seed(run, vault, page):
    title = f'PF13 Picker {run} Matrix'
    paths = [f'Protocols/{folder}/{title}.rp.json' for folder in ('OnlyPathAlpha', 'OnlyPathBeta')]
    decoy = f'Protocols/PF13 Unrelated {run}.rp.json'
    note = f'PF13 Target {run}.md'
    bodies = {}
    for idx, path in enumerate([*paths, decoy]):
        name = Path(path).name.removesuffix('.rp.json')
        nodes = []
        for n, (key, kind, fields) in enumerate((('s','start',{}),('q','question',{'questionText':f'Synthetic picker question {idx} {run}'}),('a','answer',{'displayLabel':'Synthetic finish','answerText':'SYNTHETIC_PICKER_DONE'}))):
            nodes.append(dict(id=key, kind=kind, x=n*280, y=0, width=220, height=100, fields=fields))
        doc = dict(schema='radiprotocol.protocol', version=1, id=f'pf13-picker-{run}-{idx}', title=name, createdAt=STAMP, updatedAt=STAMP,
                   nodes=nodes, edges=[dict(id='sq',fromNodeId='s',toNodeId='q'),dict(id='qa',fromNodeId='q',toNodeId='a')])
        bodies[path] = json.dumps(doc, ensure_ascii=False, indent=2) + '\n'
    bodies[note] = f'SYNTHETIC_PICKER_TARGET {run}\n'
    page.evaluate('''async ({bodies,note,root})=>{
      const a=app.vault,w=app.workspace;
      if(a.adapter.basePath!==root||Object.keys(app.plugins.plugins).join()!=='radiprotocol') throw Error('Wrong vault/plugin');
      for(const [path,text] of Object.entries(bodies)) {
        let parent='';
        for(const segment of path.split('/').slice(0,-1)) {
          parent=parent?parent+'/'+segment:segment;
          if(!a.getAbstractFileByPath(parent)) await a.createFolder(parent);
        }
        if(a.getAbstractFileByPath(path)||await a.adapter.exists(path)) throw Error('Refuse overwrite: '+path);
        await a.create(path,text);
      }
      const leaf=w.getLeaf(false);
      await leaf.openFile(a.getAbstractFileByPath(note),{active:true});
      w.setActiveLeaf(leaf,{focus:true});
      if(w.getActiveFile()?.path!==note) throw Error('Wrong active note');
    }''', dict(bodies=bodies, note=note, root=str(vault)))
    for path, body in bodies.items():
        assert (vault/path).read_bytes() == body.encode(), path
    return title, paths, note, decoy, bodies


def matrix(root, vault, context, page):
    run = root.name.partition('.')[2].lower()
    assert re.fullmatch(r'[a-z0-9]+', run)
    title, paths, note, decoy, bodies = seed(run, vault, page)
    created = {}
    dump(root/'fixture.json', dict(run=run, title=title, duplicatePaths=paths, decoy=decoy, note=note, bodies=bodies, cases=CASES))
    original_tree = tree(vault)
    dump(root/'initial-tree.json', original_tree)
    ledger = (root/'results.jsonl').open('x')
    prompt = page.locator('.prompt:visible')
    field = prompt.locator('.prompt-input')
    item = prompt.locator('.suggestion-item:not(.mod-empty)')
    runner = page.locator('.rp-runner-session-root')
    en = json.loads((REPO/'src/i18n/locales/en.json').read_text())
    labels = en['protocolEditor']
    cdp = context.new_cdp_session(page)
    issues = []
    page.on('pageerror', lambda error: issues.append(str(error)))
    # Obsidian consumes arrow keys during document capture. Observe them one
    # level earlier, passively; neither cancel nor forward any key ourselves.
    page.evaluate('''() => {window.__pf13PickerKeys=[]; window.addEventListener('keydown', e=>{
      if (e.target?.matches('.prompt-input') && ['ArrowDown','ArrowUp','Enter','Escape'].includes(e.key))
        window.__pf13PickerKeys.push({key:e.key,trusted:e.isTrusted,value:e.target.value});
    },true);}''')

    def state():
        return page.evaluate('''editor=>({editors:app.workspace.getLeavesOfType(editor).map(l=>({id:l.id,path:l.view.protocolPath??null,docId:l.view.doc?.id??null,title:l.view.doc?.title??null})),
          runnerKeys:[...app.plugins.plugins.radiprotocol.inlineRunners.keys()],
          targetEditors:app.workspace.getLeavesOfType('markdown').filter(l=>!!l.view.file&&!!l.view.editor).map(l=>({path:l.view.file.path,text:l.view.editor.getValue()}))})''', EDITOR)

    def current_rows():
        return item.evaluate_all('''items=>items.map(e=>{ const r=e.getBoundingClientRect();const s=e.querySelector('small');const b=s?.getBoundingClientRect();return {
          label:e.firstElementChild?.textContent??'', secondary:s?.textContent??'',
          selected:e.classList.contains('is-selected'), visible:r.width>0&&r.height>0&&getComputedStyle(e).visibility==='visible',
          secondaryVisible:!!b&&b.width>0&&b.height>0&&getComputedStyle(s).visibility==='visible'
        };})''')

    def open_picker(mode):
        page.get_by_role('button', name=en['pluginMenu']['runProtocol' if mode=='run' else 'openProtocolEditor'], exact=True).click()
        expect(field).to_be_focused()
        assert field.evaluate('el=>el.isActiveElement()')
        if mode == 'editor':
            expect(field).to_have_attribute('placeholder', labels['openPickerPlaceholder'])
        page.evaluate('window.__pf13PickerKeys.length=0')

    def query(text):
        field.fill(text)
        expect(field).to_have_value(text)

    def assert_rows(paths_expected, create=None, unordered=False):
        expect(item).to_have_count(len(paths_expected)+int(create is not None))
        rows = current_rows()
        assert all(r['visible'] and r['secondaryVisible'] for r in rows), rows
        existing = rows[:len(paths_expected)]
        got = [r['secondary'] for r in existing]
        assert (set(got)==set(paths_expected) if unordered else got==list(paths_expected)), rows
        assert all(r['label']==Path(r['secondary']).name.removesuffix('.rp.json') for r in existing), rows
        if create is not None:
            assert rows[-1]['label']==labels['createProtocolSuggestion'].format(title=create), rows
            assert rows[-1]['secondary']==labels['createProtocolHint'], rows
        if rows:
            assert [i for i,r in enumerate(rows) if r['selected']]==[0], rows
        return rows

    def selected(index):
        expect(item.nth(index)).to_have_class(re.compile(r'\bis-selected\b'))
        assert [i for i,r in enumerate(current_rows()) if r['selected']]==[index]

    def key(name):
        assert field.evaluate('el=>el.isActiveElement()')
        field.press(name)

    def gone():
        expect(prompt).to_have_count(0)

    def edit_selected(path):
        page.wait_for_function('''([editor,path])=>app.workspace.getLeavesOfType(editor).some(l=>l.view.protocolPath===path&&!!l.view.doc)''', arg=[EDITOR,path])
        hits = [e for e in state()['editors'] if e['path']==path]
        assert len(hits)==1, hits
        doc = json.loads((vault/path).read_text())
        assert (hits[0]['title'],hits[0]['docId'])==(doc['title'],doc['id']), hits
        return hits[0]

    def capture(case):
        page.screenshot(path=root/(case+'.png'))
        return cdp.send('Accessibility.getFullAXTree')

    def record(case, keys, **detail):
        actual = page.evaluate('window.__pf13PickerKeys')
        assert [event['key'] for event in actual]==list(keys) and all(event['trusted'] for event in actual), actual
        actual_tree = tree(vault)
        expected = {**original_tree, **created}
        assert actual_tree==expected, (case, actual_tree, expected)
        assert not issues, issues
        live = state()
        notes = [x['text'] for x in live['targetEditors'] if x['path']==note]
        assert all(x==bodies[note] for x in notes), notes
        line = json.dumps(dict(case=case, verdict='PASS', keys=actual, tree=actual_tree, **detail), ensure_ascii=False, sort_keys=True)
        print(line, flush=True)
        ledger.write(line+'\n')
        ledger.flush()

    def create_readback(name):
        path = f'Protocols/{name}.rp.json'
        hit = edit_selected(path)
        data = (vault/path).read_bytes()
        doc = json.loads(data)
        assert doc['title']==name and doc['id']==hit['docId'] and doc['schema']=='radiprotocol.protocol' and doc['version']==1, doc
        assert [n['kind'] for n in doc['nodes']]==['start'] and doc['edges']==[], doc
        with (root/(name.replace(' ','-')+'.created.json')).open('xb') as f:
            f.write(data)
        created[path] = sha(vault/path)
        return dict(path=path, title=doc['title'], id=doc['id'], sha256=created[path])

    with ledger, zipfile.ZipFile(root/'raw-ax.zip','x',compression=zipfile.ZIP_DEFLATED) as ax:
        def snapshot(case):
            ax.writestr(case+'.json', json.dumps(capture(case), ensure_ascii=False))

        open_picker('run')
        query('pIcKeR '+run.upper()+' MaT')
        rows = assert_rows(paths, unordered=True)
        order = [r['secondary'] for r in rows]
        snapshot('run-partial-duplicates')
        key('ArrowDown'); selected(1)
        key('Escape'); gone()
        expect(runner).to_have_count(0)
        assert not state()['runnerKeys'] and not state()['editors']
        record(CASES[0], ('ArrowDown','Escape'), rows=rows)

        open_picker('run')
        query(f'{run} Mat')
        rows = assert_rows(order)
        key('ArrowDown'); selected(1)
        key('ArrowUp'); selected(0)
        key('ArrowDown'); selected(1)
        key('Enter'); gone()
        index = paths.index(order[1])
        question = f'Synthetic picker question {index} {run}'
        expect(runner.get_by_text(question, exact=True)).to_be_visible()
        assert state()['runnerKeys']==[f'{order[1]}#{note}']
        runner.locator('.rp-runner-session-close-btn').click()
        expect(runner).to_have_count(0)
        assert not state()['runnerKeys']
        record(CASES[1], ('ArrowDown','ArrowUp','ArrowDown','Enter'), rows=rows, selectedPath=order[1], question=question)

        open_picker('run')
        query('OnlyPathBeta')
        expect(item).to_have_count(0)
        key('Enter')
        expect(field).to_be_visible()
        expect(runner).to_have_count(0)
        key('Escape'); gone()
        record(CASES[2], ('Enter','Escape'), query='OnlyPathBeta', rows=[])

        open_picker('editor')
        expect(field).to_have_value('')
        rows = assert_rows([*paths,decoy], unordered=True)
        editor_order = [r['secondary'] for r in rows if r['secondary'] in paths]
        key('Escape'); gone()
        assert not state()['editors']
        record(CASES[3], ('Escape',), rows=rows)

        open_picker('editor')
        query('   ')
        rows = assert_rows([r['secondary'] for r in rows])
        key('Enter'); gone()
        hit = edit_selected(rows[0]['secondary'])
        record(CASES[4], ('Enter',), rows=rows, opened=hit)

        open_picker('editor')
        query('  '+title.swapcase()+'  ')
        rows = assert_rows(editor_order)
        key('ArrowDown'); selected(1)
        key('Enter'); gone()
        hit = edit_selected(editor_order[1])
        record(CASES[5], ('ArrowDown','Enter'), rows=rows, opened=hit)

        open_picker('editor')
        partial = f'Picker {run} Mat'
        query('  '+partial+'  ')
        rows = assert_rows(editor_order, partial)
        snapshot('editor-partial-matches-first')
        key('Enter'); gone()
        hit = edit_selected(editor_order[0])
        record(CASES[6], ('Enter',), rows=rows, opened=hit)

        novel = f'PF13 Novel {run}'
        open_picker('editor')
        query('  '+novel+'  ')
        rows = assert_rows([], novel)
        snapshot('editor-create-only')
        key('Escape'); gone()
        assert not (vault/f'Protocols/{novel}.rp.json').exists()
        assert tree(vault)==original_tree
        assert state()['editors'][0]['path']==editor_order[0]
        cancelled = page.evaluate('window.__pf13PickerKeys')
        assert cancelled==[dict(key='Escape',trusted=True,value='  '+novel+'  ')], cancelled
        open_picker('editor')
        query('  '+novel+'  ')
        assert_rows([], novel)
        key('Enter'); gone()
        persist = create_readback(novel)
        record(CASES[7], ('Enter',), rows=rows, cancelledKeys=cancelled, created=persist)

        open_picker('editor')
        query('  '+partial+'  ')
        rows = assert_rows(editor_order, partial)
        key('ArrowDown'); selected(1)
        key('ArrowDown'); selected(2)
        snapshot('editor-explicit-create-selected')
        key('Enter'); gone()
        persist = create_readback(partial)
        record(CASES[8], ('ArrowDown','ArrowDown','Enter'), rows=rows, created=persist)

    final = tree(vault)
    assert len(set(final)-set(original_tree))==2 and all(final[p]==h for p,h in original_tree.items())
    assert len(created)==2 and not issues, issues
    dump(root/'final-tree.json', final)
    dump(root/'final-state.json', state())
    records = [json.loads(line) for line in (root/'results.jsonl').read_text().splitlines()]
    assert tuple(r['case'] for r in records)==CASES and all(r['verdict']=='PASS' for r in records)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('root', type=Path)
    root = parser.parse_args().root.resolve(strict=True)
    assert root.parent==TMP and re.fullmatch(r'pf13-picker\.[A-Za-z0-9]+', root.name)
    assert not any((root/k).exists() for k in ('vault','launch.json','results.jsonl'))
    launch(root, root/'vault')
