"""Bounded native minimum-host check. Official 1.7.4 ARM64, synthetic only."""
import argparse
import base64
import gzip
import hashlib
import json
import os
import re
import select
import subprocess
import sys
import time
import urllib.request
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from playwright.sync_api import Error as PlaywrightError, expect, sync_playwright

sys.dont_write_bytecode = True
REPO = Path(subprocess.check_output(['git', 'rev-parse', '--show-toplevel'], text=True).strip())
TMP = Path(os.environ['TMPDIR']).resolve()
PRIOR = REPO/'.rpiv/artifacts/validation/2026-12-02_pf13-sidebar-flow-native'
sys.path.insert(0, str(PRIOR))
import native_sidebar_flow as suite
from native_close import assets, dump, port_free, sha

VERSION = '1.7.4'
ARCHIVE_HASH = 'fdf1f679485cb59524bf85d59854e7d1e064622b52702c7507112e7924fac477'
HOST_HASH = 'ce5b0407c67a8301b0cc164aeff2c0509d4a52fbe448101864145cd7b6a697ae'
ASAR_HASH = '454462e6316bb9ea9726403e887a8be691eb34b2cff70a0a8d6db4d3de7615d9'
ENDPOINT = 'http://127.0.0.1:9233'
CASES = (*suite.CASES, 'floating-picker-escape-and-write', 'editor-existing-protocol', 'settings-folder-keyboard-apply')


def verify_host(cache):
    release = json.loads((cache/'release.json').read_text())
    feed = json.loads((cache/'desktop-tag-feed.json').read_text())
    name = f'obsidian-{VERSION}-arm64.tar.gz'
    archive = cache/name
    host = cache/f'obsidian-{VERSION}-arm64/obsidian'
    asar = host.parent/'resources/obsidian.asar'
    standalone = cache/f'obsidian-{VERSION}.asar.gz'
    asset, = [a for a in release['assets'] if a['name'] == name]
    assert release['tag_name'] == 'v'+VERSION and not release['draft'] and not release['prerelease']
    assert asset['size'] == archive.stat().st_size and sha(archive) == ARCHIVE_HASH
    assert asset['browser_download_url'].startswith('https://github.com/obsidianmd/obsidian-releases/releases/download/v1.7.4/')
    assert feed['latestVersion'] == VERSION and base64.b64decode(feed['hash'], validate=True).hex() == sha(standalone)
    with gzip.open(standalone, 'rb') as f:
        assert hashlib.file_digest(f, 'sha256').hexdigest() == sha(asar) == ASAR_HASH
    assert sha(host) == HOST_HASH
    return host


def install_plugin(page, vault):
    page.wait_for_function('path=>window.app?.vault?.adapter?.basePath===path', arg=str(vault), timeout=20000)
    assert page.title().endswith('Obsidian v'+VERSION), page.title()
    page.get_by_role('button', name='Trust author and enable plugins', exact=True).click(timeout=15000)
    page.evaluate('() => {app.setting.open(); app.setting.openTabById("community-plugins");}')
    row = page.locator('.setting-item').filter(has=page.get_by_text('Protocol Former', exact=True))
    row.locator('.checkbox-container').click()
    # Older app doesn't expose a settingTab property on Plugin. Observe the actual menu.
    page.locator('.rp-plugin-menu-view').wait_for(state='attached')
    assert page.evaluate('Object.keys(app.plugins.plugins)') == ['radiprotocol']
    page.evaluate('app.setting.close()')


def open_settings(page):
    page.evaluate('() => {app.setting.open(); app.setting.openTabById("radiprotocol");}')
    page.wait_for_function('app.setting.activeTab?.id === "radiprotocol"')


def extras(out, context, page, vault, fixture, ax, readbacks):
    assert page.evaluate('app.vault.adapter.basePath') == str(vault)
    settings_file = vault/'.obsidian/plugins/radiprotocol/data.json'
    open_settings(page)
    sidebar = suite.LOCALE['settings']['useSidebarRunner']
    # Scope the toggle by its actual settings row; don't require host AX checked-state.
    switch = page.locator('.setting-item').filter(has=page.get_by_text(sidebar, exact=True)).locator('.checkbox-container')
    switch.click()
    page.wait_for_function('!app.plugins.plugins.radiprotocol.settings.useSidebarRunner')
    page.evaluate('app.setting.close()')
    note = 'Floating minimum.md'
    token = f'SYNTHETIC_FLOATING_BASE_{out.name}\n'
    page.evaluate('async ({note, token})=>{if(app.vault.getAbstractFileByPath(note)) throw Error("Refuse overwrite"); await app.vault.create(note,token)}', dict(note=note, token=token))
    suite.open_note(page, vault, note)
    run = page.get_by_role('button', name=suite.LOCALE['pluginMenu']['runProtocol'], exact=True)
    run.click()
    prompt = page.locator('.prompt:visible .prompt-input')
    expect(prompt).to_be_focused()
    prompt.fill('Synthetic Sidebar')
    expect(page.locator('.prompt:visible .suggestion-item small')).to_have_text(suite.PROTOCOL)
    prompt.press('Escape')
    expect(prompt).to_have_count(0)
    assert (vault/note).read_bytes() == token.encode()
    suite.protocol_picker(page, 'runProtocol')
    floating = page.locator('.rp-inline-runner-container:visible')
    expect(floating.get_by_text(suite.FIRST, exact=True)).to_be_visible()
    page.wait_for_function('''([n,p])=>{const x=[...app.plugins.plugins.radiprotocol.inlineRunners.values()]; return x.length===1 && x[0].getTargetNote().path===n && x[0].getCanvasFilePath()===p;}''', arg=[note,suite.PROTOCOL])
    floating.locator('button.rp-answer-btn').filter(has_text=re.compile(r'^Finish ordinary run$')).click()
    expect(floating.get_by_role('heading', name='Protocol complete', exact=True)).to_be_visible()
    expected = token + suite.NORMAL
    assert (vault/note).read_bytes() == expected.encode()
    assert page.evaluate('n=>app.workspace.getLeavesOfType("markdown").filter(l=>l.view.file?.path===n).map(l=>l.view.editor?.getValue())', note) == [expected]
    suite.capture(page, context, ax, out, 'floating-completion', [('heading', 'Protocol complete')])
    for i, label in enumerate(suite.CHECK):
        box = floating.get_by_role('checkbox', name=label, exact=True)
        if i == 0:
            box.click()
        else:
            box.press('Space')
    expect(floating).to_have_count(0)
    suite.record(out, 'floating-picker-escape-and-write', note=note, expected=expected, sha256=sha(vault/note))

    initial = (vault/suite.PROTOCOL).read_bytes()
    assert sha(vault/suite.PROTOCOL) == fixture['inputs'][suite.PROTOCOL]
    readbacks.writestr('before-editor/'+suite.PROTOCOL, initial)
    editor_opened_at = datetime.now(timezone.utc)
    suite.protocol_picker(page, 'openProtocolEditor')
    page.wait_for_function('''path=>app.workspace.getLeavesOfType('radiprotocol-protocol-editor').some(l=>l.view.protocolPath===path&&!!l.view.doc)''', arg=suite.PROTOCOL)
    doc_id = page.evaluate('''path=>app.workspace.getLeavesOfType('radiprotocol-protocol-editor').find(l=>l.view.protocolPath===path).view.doc.id''', suite.PROTOCOL)
    assert doc_id == json.loads((vault/suite.PROTOCOL).read_bytes())['id']
    expect(page.get_by_text(suite.FIRST, exact=True).last).to_be_visible()
    page.screenshot(path=out/'editor-existing.png')
    suite.record(out, 'editor-existing-protocol', path=suite.PROTOCOL, documentId=doc_id, observed=suite.FIRST)

    open_settings(page)
    before = settings_file.read_bytes()
    snippet_root = 'Snippets/MinHostScratch'
    page.evaluate('async path=>{if(app.vault.getAbstractFileByPath(path)) throw Error("Refuse overwrite"); await app.vault.createFolder(path)}', snippet_root)
    field = page.get_by_role('textbox', name=suite.LOCALE['settings']['snippetFolder'], exact=True)
    field.click()
    assert field.evaluate('e=>document.activeElement===e && (!e.isActiveElement || e.isActiveElement())')
    field.fill('MinHost')
    suggestion = page.locator('.suggestion-container:visible .suggestion-item')
    expect(suggestion).to_have_text(snippet_root)
    field.press('Escape')
    expect(suggestion).to_have_count(0)
    expect(field).to_have_value('MinHost')
    assert settings_file.read_bytes() == before
    field.fill('MinHostScratch')
    expect(suggestion).to_have_text(snippet_root)
    field.press('ArrowDown')
    field.press('Enter')
    expect(field).to_have_value(snippet_root)
    assert settings_file.read_bytes() == before
    suite.capture(page, context, ax, out, 'settings-draft', [('textbox', suite.LOCALE['settings']['snippetFolder'])])
    page.get_by_role('button', name=suite.LOCALE['settings']['storageApply'], exact=True).click()
    expect(page.locator('[data-rp-storage-status]')).to_have_text(suite.LOCALE['settings']['storageApplied'])
    result = settings_file.read_bytes()
    saved = json.loads(result)
    assert saved['snippetFolderPath'] == snippet_root and saved['protocolFolderPath'] == 'Protocols'
    assert not saved['useSidebarRunner']
    assert page.evaluate('app.plugins.plugins.radiprotocol.settings.snippetFolderPath') == snippet_root
    assert page.evaluate('app.plugins.plugins.radiprotocol.registryClient.baseUrls') == []
    readbacks.writestr('saved-settings.json', result)
    suite.record(out, 'settings-folder-keyboard-apply', draftOnlyUntilApply=True, path=snippet_root, sha256=sha(settings_file))
    return note, expected, result, initial, editor_opened_at


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('cache', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    cache, out = args.cache.resolve(), args.output.resolve()
    assert cache.parent == TMP and cache.name.startswith('pf13-public-floor.')
    assert out.parent == TMP and out.name.startswith('pf13-floor-run.') and not any(out.iterdir())
    host = verify_host(cache)
    port_free()
    root = out/'sidebar'
    vault, verified, fixture = suite.seed(root, out.name)
    plugin = vault/'.obsidian/plugins/radiprotocol'
    assert root.resolve() == root and assets(plugin) == verified == assets(REPO)
    command = [str(host), '--user-data-dir='+str(root/'config/obsidian'), '--remote-debugging-address=127.0.0.1', '--remote-debugging-port=9233', '--disable-gpu', '--no-first-run', '--no-proxy-server', '--host-resolver-rules=EXCLUDE 127.0.0.1, EXCLUDE localhost, MAP * ~NOTFOUND']
    out.joinpath('results.jsonl').touch(exist_ok=False)
    proc, complete, result = None, False, None
    rfd,wfd = os.pipe()
    with (out/'xvfb.log').open('x') as xlog, (out/'obsidian.log').open('x') as log:
        x = subprocess.Popen(['Xvfb','-displayfd',str(wfd),'-screen','0','1280x900x24','-nolisten','tcp'], pass_fds=(wfd,), stdout=xlog, stderr=subprocess.STDOUT)
        os.close(wfd)
        try:
            try:
                assert select.select([rfd], [], [], 10)[0], 'No private Xvfb display'
                display = os.read(rfd, 100).decode().strip()
            finally:
                os.close(rfd)
            assert display.isdigit(), display
            env = {**os.environ, 'HOME':str(root/'home'), 'XDG_CONFIG_HOME':str(root/'config'), 'XDG_CACHE_HOME':str(root/'cache'), 'DISPLAY':':'+display}
            proc = subprocess.Popen(command, env=env, stdout=log, stderr=subprocess.STDOUT)
            dump(out/'launch.json', dict(vault=str(vault), pid=proc.pid, xvfb=x.pid, display=display, command=command, assets=verified, arch=os.uname().machine, source=subprocess.check_output(['git','rev-parse','HEAD'], text=True).strip(), min=json.loads((plugin/'manifest.json').read_text())['minAppVersion'], archiveSha=ARCHIVE_HASH, executableSha=HOST_HASH, asarSha=ASAR_HASH, cases=CASES))
            deadline = time.monotonic()+26
            while time.monotonic()<deadline:
                assert proc.poll() is None, proc.returncode
                try:
                    with urllib.request.urlopen(ENDPOINT+'/json/version', timeout=1) as r:
                        cdp_version = json.load(r)
                    break
                except OSError:
                    time.sleep(.15)
            else:
                raise RuntimeError('No isolated CDP')
            with sync_playwright() as pw:
                browser = pw.chromium.connect_over_cdp(ENDPOINT, timeout=8000)
                context, = browser.contexts
                page = None
                for _ in range(120):
                    page = next((p for p in context.pages if p.url.startswith('app://obsidian.md/index.html')), None)
                    if page:
                        break
                    time.sleep(.15)
                assert page is not None, [p.url for p in context.pages]
                page.set_default_timeout(6000)
                errors, http = [], []
                page.on('pageerror', lambda e: errors.append(str(e)))
                page.on('request', lambda r: http.append(r.url) if r.url.startswith(('http://','https://')) else None)
                net = context.new_cdp_session(page)
                net.send('Network.enable')
                net.send('Network.emulateNetworkConditions', dict(offline=True, latency=0, downloadThroughput=0, uploadThroughput=0))
                try:
                    install_plugin(page, vault)
                    page.wait_for_function('navigator.onLine===false')
                    scope = page.evaluate('''() => ({title:document.title,vault:app.vault.adapter.basePath,versions:process.versions,plugins:Object.keys(app.plugins.plugins), registry:app.plugins.plugins.radiprotocol.registryClient.baseUrls, offline:!navigator.onLine,theme:document.body.classList.contains('theme-dark')?'dark':'light'})''')
                    # The explicit non-HTTPS loopback override is rejected fail-closed;
                    # it must not fall through to the production registry.
                    assert scope['vault'] == str(vault) and scope['registry'] == [], scope
                    dump(out/'host.json', {**scope, 'cdp':cdp_version})
                    with zipfile.ZipFile(out/'raw-ax.zip','x',zipfile.ZIP_DEFLATED) as ax, zipfile.ZipFile(out/'raw-readbacks.zip','x',zipfile.ZIP_DEFLATED) as readbacks:
                        suite.exercise(context, page, vault, out, fixture, ax, readbacks)
                        result = extras(out, context, page, vault, fixture, ax, readbacks)
                    assert not errors and not http, (errors, http)
                    assert assets(plugin) == verified == assets(REPO)
                    complete = True
                except BaseException:
                    if not page.is_closed():
                        page.screenshot(path=out/'failure.png', timeout=3500)
                        dump(out/'failure-dom.json', page.evaluate('''() => ({title:document.title,active:document.activeElement?.outerHTML.slice(0,600), modal:[...document.querySelectorAll('.modal')].map(e=>e.innerText.slice(0,2500)),settings:[...document.querySelectorAll('.setting-item')].map(e=>[e.innerText.slice(0,200),e.querySelector('.checkbox-container')?.outerHTML.slice(0,300)]).slice(0,30), html:document.body.innerText.slice(-2500)})'''))
                    raise
                finally:
                    dump(out/'renderer.json', dict(pageErrors=errors, httpRequests=http))
                    if not page.is_closed() and page.evaluate('path=>window.app?.vault?.adapter?.basePath===path', str(vault)):
                        try:
                            page.evaluate('() => require("@electron/remote").app.quit()')
                        except PlaywrightError as error:
                            if 'closed' not in str(error).lower():
                                raise
            proc.wait(timeout=15)
        finally:
            if proc and proc.poll() is None:
                try:
                    proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    proc.terminate()
                    proc.wait(timeout=15)
            x.terminate()
            x.wait(timeout=15)
            port_free()
            gone = not any(Path(f'/proc/{p.pid}').exists() for p in (proc,x) if p)
            dump(out/'exit.json', dict(hostExit=proc.returncode if proc else None, cdpFree=True, ownedPidsGone=gone, actionsCompleted=complete))
            assert gone and (not complete or proc.returncode == 0)
    assert complete and result
    note, wanted, saved, initial, editor_opened_at = result
    paths = {fixture['notes'][k]: v for k,v in fixture['expected'].items()}
    paths[note] = wanted
    for path, content in paths.items():
        assert (vault/path).read_bytes() == content.encode(), path
    assert (plugin/'data.json').read_bytes() == saved
    # Opening the editor persists its initial viewport; the entire remainder
    # must equal the original protocol, not just selected nodes or counts.
    protocol = json.loads((vault/suite.PROTOCOL).read_bytes())
    viewport = protocol.pop('viewport')
    updated = protocol.pop('updatedAt')
    baseline = json.loads(initial)
    baseline.pop('updatedAt')
    assert protocol == baseline and viewport == {'x': 0, 'y': 0, 'zoom': 1}
    assert editor_opened_at <= datetime.fromisoformat(updated) <= datetime.now(timezone.utc)
    assert sha(vault/suite.SNIPPET) == fixture['inputs'][suite.SNIPPET]
    dump(out/'editor-metadata.json', {'onlyChanged': ['updatedAt', 'viewport'], 'updatedAt': updated, 'viewport': viewport})
    with zipfile.ZipFile(out/'raw-readbacks.zip','a',zipfile.ZIP_DEFLATED) as readbacks:
        for path in (*paths, *fixture['inputs'], '.obsidian/plugins/radiprotocol/data.json'):
            readbacks.writestr('after-quit/'+path, (vault/path).read_bytes())
    rows = [json.loads(line) for line in (out/'results.jsonl').read_text().splitlines()]
    assert [r['case'] for r in rows] == list(CASES) and all(r['verdict']=='PASS' for r in rows)
    dump(out/'post-quit.json', {path:sha(vault/path) for path in (*paths,*fixture['inputs'],'.obsidian/plugins/radiprotocol/data.json')})


if __name__ == '__main__':
    main()
