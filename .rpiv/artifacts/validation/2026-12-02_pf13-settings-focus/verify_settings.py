"""Native keyboard/storage checks for an explicitly scoped synthetic vault.
Requires the isolated host on loopback 9233 and verified Obsidian host focus.
A window manager can help a virtual desktop behave normally, but is not a
proven universal requirement. Reuses no production vaults or transports. A failed focus guard is a harness
failure, not proof of an Obsidian/Protocol Former defect.
"""
import hashlib
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
VAULT = ROOT / 'vault'
DATA = VAULT / '.obsidian/plugins/radiprotocol/data.json'
RESULTS = ROOT / 'settings-final-results.jsonl'
assert not RESULTS.exists(), 'Refuse overwriting prior evidence'
REPO = Path('/home/hermes/projects/protocol-former')
ASSETS = {}
for name in ['main.js', 'styles.css', 'manifest.json']:
    source = (REPO / name).read_bytes()
    installed = (VAULT / '.obsidian/plugins/radiprotocol' / name).read_bytes()
    assert source == installed, 'Installed asset mismatch: ' + name
    ASSETS[name] = hashlib.sha256(installed).hexdigest()


def record(name, detail):
    row = {'name': name, 'result': 'PASS', 'detail': detail}
    with RESULTS.open('a') as f:
        f.write(json.dumps(row, ensure_ascii=False) + '\n')
    print(json.dumps(row, ensure_ascii=False), flush=True)


with sync_playwright() as pw:
    browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
    context = browser.contexts[0]
    main = next(p for p in context.pages if p.url.startswith('app://obsidian.md'))
    assert main.evaluate('app.vault.adapter.basePath') == str(VAULT)
    errors = []
    context.on('page', lambda p: p.on('pageerror', lambda e: errors.append(str(e))))
    main.on('pageerror', lambda e: errors.append(str(e)))
    main.evaluate('''async () => {
      for(const path of ['Snippets/Alpha','Snippets/Beta']) {
        if(!app.vault.getAbstractFileByPath(path)) await app.vault.createFolder(path);
      }
      const p=app.plugins.plugins.radiprotocol;
      if(window.__pf13SettingsProbe) throw Error('Probe already installed');
      const originalSave=p.saveStoragePaths, originalRebuild=p.rebuildLibraryServices;
      window.__pf13SettingsProbe={save:0,rebuild:0,restore(){p.saveStoragePaths=originalSave;p.rebuildLibraryServices=originalRebuild;}};
      p.saveStoragePaths=async function(...args){__pf13SettingsProbe.save++;return originalSave.apply(this,args)};
      p.rebuildLibraryServices=async function(...args){__pf13SettingsProbe.rebuild++;return originalRebuild.apply(this,args)};
    }''')

    def counts():
        return main.evaluate('() => ({save:__pf13SettingsProbe.save,rebuild:__pf13SettingsProbe.rebuild})')

    def focus(page, field):
        page.bring_to_front()
        main.evaluate('''popout => {
          const ws=require('@electron/remote').BrowserWindow.getAllWindows();
          const target=ws.find(w=>w.getTitle().startsWith(popout?'Settings -':'New tab -'));
          if(!target) throw Error('Missing scoped test window');
          target.focus();
        }''', page != main)
        field.click()
        page.wait_for_timeout(80)
        state = field.evaluate('e => ({active:e.isActiveElement(),owner:e.ownerDocument.title,docActive:e.ownerDocument.activeElement===e,shown:e.isShown()})')
        assert state['active'] and state['docActive'] and state['shown'], state
        return state

    try:
        for mode, popout, protocol, snippet in [
            ('popout', True, 'Protocols/A', 'Snippets/Alpha'),
            ('same-window', False, 'Protocols/B', 'Snippets/Beta'),
        ]:
            main.evaluate('popout => {app.setting.close();app.vault.setConfig("settingsPopoutWindow",popout);app.setting.open();app.setting.openTabById("radiprotocol");}', popout)
            main.wait_for_timeout(350)
            page = next(p for p in context.pages if p != main and 'Settings' in p.title()) if popout else main
            page.on('pageerror', lambda e: errors.append(str(e)))
            before = DATA.read_bytes()
            start = counts()
            field = page.get_by_role('textbox', name='Protocol folder', exact=True)
            state = focus(page, field)
            field.fill('Proto')
            page.wait_for_timeout(100)
            items = page.locator('.suggestion-item')
            assert items.all_text_contents() == ['Protocols', 'Protocols/A', 'Protocols/B']
            assert all(items.nth(i).is_visible() for i in range(3))
            record(mode + '/focused-visible-protocol-suggestions', {'focus':state,'items':items.all_text_contents()})
            page.screenshot(path=str(ROOT / (mode + '-final-suggestions.png')))
            layout = items.evaluate_all('els => els.map(e=>{let r=e.getBoundingClientRect();return {width:r.width,height:r.height,top:r.top,bottom:r.bottom,viewportHeight:innerHeight}})')
            assert all(r['width'] > 0 and r['height'] > 0 and r['top'] >= 0 and r['bottom'] <= r['viewportHeight'] for r in layout), layout
            # Escape while the popup is definitely OPEN; text is retained.
            field.press('Escape')
            assert page.locator('.suggestion-container').count() == 0
            assert field.input_value() == 'Proto'
            field.fill('Protoc')
            assert page.locator('.suggestion-item').count() == 3
            # Native ArrowDown and Enter, not direct onChooseSuggestion calls.
            field.press('ArrowDown')
            if protocol == 'Protocols/B':
                field.press('ArrowDown')
            field.press('Enter')
            assert field.input_value() == protocol, field.input_value()
            field.press('Escape')
            assert page.locator('.suggestion-container').count() == 0
            assert field.input_value() == protocol
            assert DATA.read_bytes() == before and counts() == start
            record(mode + '/protocol-arrow-enter-escape-draft-only', {'value':protocol,'counts':counts(),'persistedUnchanged':True})
            snippet_field = page.get_by_role('textbox', name='Snippet folder', exact=True)
            focus(page, snippet_field)
            snippet_field.fill('Snippet')
            page.wait_for_timeout(80)
            assert page.locator('.suggestion-item').all_text_contents() == ['Snippets','Snippets/Alpha','Snippets/Beta']
            snippet_field.press('Escape')
            assert page.locator('.suggestion-container').count() == 0
            assert snippet_field.input_value() == 'Snippet'
            snippet_field.fill('Snippe')
            assert page.locator('.suggestion-item').count() == 3
            snippet_field.press('ArrowDown')
            if snippet == 'Snippets/Beta':
                snippet_field.press('ArrowDown')
            snippet_field.press('Enter')
            assert snippet_field.input_value() == snippet
            snippet_field.press('Escape')
            assert page.locator('.suggestion-container').count() == 0
            assert DATA.read_bytes() == before and counts() == start
            record(mode + '/snippet-arrow-enter-escape-draft-only', {'value':snippet,'counts':counts(),'persistedUnchanged':True})
            focus(page, field)
            field.fill('NO_SYNTHETIC_FOLDER_MATCH')
            page.wait_for_timeout(80)
            assert page.locator('.suggestion-container').count() == 0
            field.fill('../escape')
            apply = page.get_by_role('button', name='Apply paths', exact=True)
            apply.click()
            page.wait_for_timeout(120)
            assert DATA.read_bytes() == before and counts() == start
            assert field.get_attribute('aria-invalid') == 'true'
            record(mode + '/no-match-and-traversal-no-save', {'counts':counts(),'persistedUnchanged':True})
            field.fill(protocol)
            apply.click()
            page.wait_for_function('document.querySelector("[data-rp-storage-status]").innerText.includes("applied") || document.querySelector("[data-rp-storage-status]").innerText.includes("saved")')
            expected = {'save':start['save']+1,'rebuild':start['rebuild']+1}
            assert counts() == expected, counts()
            saved = json.loads(DATA.read_text())
            assert (saved['protocolFolderPath'],saved['snippetFolderPath']) == (protocol,snippet), saved
            apply.click()
            page.wait_for_timeout(100)
            assert counts() == expected
            record(mode + '/apply-exactly-once-readback-and-noop', {'counts':counts(),'protocolFolderPath':saved['protocolFolderPath'],'snippetFolderPath':saved['snippetFolderPath'],'sha256':hashlib.sha256(DATA.read_bytes()).hexdigest()})
            # Reopen through real host lifecycle, assert no stale popup / lost saved paths.
            main.evaluate('() => {app.setting.close();app.setting.open();app.setting.openTabById("radiprotocol");}')
            main.wait_for_timeout(250)
            page = next(p for p in context.pages if p != main and 'Settings' in p.title()) if popout else main
            field = page.get_by_role('textbox', name='Protocol folder', exact=True)
            assert field.input_value() == protocol
            assert page.get_by_role('textbox',name='Snippet folder',exact=True).input_value() == snippet
            focus(page,field)
            field.fill('Proto')
            page.wait_for_timeout(80)
            assert page.locator('.suggestion-item').count() == 3
            field.press('Escape')
            assert page.locator('.suggestion-container').count() == 0
            assert counts() == expected
            record(mode + '/reopen-suggestions-escape', {'restoredSavedPaths':True,'counts':counts()})
        assert not errors, errors
        record('native/no-pageerrors-and-exact-installed-assets', {'errors':errors,'host':main.title(),'sourceAndInstalledHashes':ASSETS})
    finally:
        main.evaluate('() => {__pf13SettingsProbe.restore();delete window.__pf13SettingsProbe;app.setting.close();}')
