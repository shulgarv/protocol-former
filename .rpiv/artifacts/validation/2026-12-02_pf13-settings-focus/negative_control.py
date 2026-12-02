"""Controlled inactive-window guard and native AX observation, not a screen reader."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent
with sync_playwright() as pw:
    browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
    context = browser.contexts[0]
    main = next(p for p in context.pages if p.url.startswith('app://obsidian.md'))
    assert main.evaluate('app.vault.adapter.basePath') == str(ROOT / 'vault')
    main.evaluate('() => {app.setting.close();app.vault.setConfig("settingsPopoutWindow",true);app.setting.open();app.setting.openTabById("radiprotocol");}')
    main.wait_for_timeout(250)
    settings = next(p for p in context.pages if p != main and 'Settings' in p.title())
    settings.bring_to_front()
    field = settings.get_by_role('textbox',name='Protocol folder',exact=True)
    field.click()
    field.fill('Proto')
    field.press('Escape')
    # Deliberately activate MAIN, then direct automation into inactive Settings.
    main.evaluate('() => {require("@electron/remote").BrowserWindow.getAllWindows().find(w=>!w.getTitle().startsWith("Settings -")).focus();}')
    main.wait_for_timeout(100)
    field.fill('Protoc')
    settings.wait_for_timeout(100)
    negative = {
        'classification':'intentional inactive-window negative control, not the original initial-state repro',
        'field':field.evaluate('e=>({active:e.isActiveElement(),docActive:e.doc.activeElement===e,shown:e.isShown()})'),
        'hostActive':main.evaluate('activeWindow.document.title'),
        'items':settings.locator('.suggestion-item').all_text_contents(),
    }
    assert not negative['field']['active'] and not negative['items'], negative
    print(json.dumps(negative,indent=2))
    (ROOT / 'inactive-window-negative-control.json').write_text(json.dumps(negative,indent=2)+'\n')
    # Restore native focus without monkey-patching activeWindow or host methods.
    main.evaluate('() => {require("@electron/remote").BrowserWindow.getAllWindows().find(w=>w.getTitle().startsWith("Settings -")).focus();}')
    field.click()
    field.fill('Proto')
    settings.wait_for_timeout(100)
    assert field.evaluate('e=>e.isActiveElement()')
    assert settings.locator('.suggestion-item').count() == 3
    field.press('Escape')
    client = context.new_cdp_session(settings)
    nodes = client.send('Accessibility.getFullAXTree')['nodes']
    controls = [{'role':n.get('role',{}).get('value'),'name':n.get('name',{}).get('value','')} for n in nodes if n.get('role',{}).get('value') in ['checkbox','combobox','textbox']]
    result={'classification':'AX observation only, no screen-reader interaction','controls':controls}
    print(json.dumps(result,ensure_ascii=False,indent=2))
    (ROOT / 'settings-ax-observation.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    main.evaluate('() => {app.setting.close();}')
