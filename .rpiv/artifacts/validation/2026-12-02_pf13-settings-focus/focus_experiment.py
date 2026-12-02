"""Controlled host-focus experiment: run once without and once with a WM.
Run from a fresh synthetic host if replicating startup conditions. Does not
modify plugin code or overrides and records rather than assumes focus state.
"""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent
label = sys.argv[1]
output = ROOT / (label + '-focus.json')
assert not output.exists(), output
with sync_playwright() as pw:
    browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
    context = browser.contexts[0]
    main = next(p for p in context.pages if p.url.startswith('app://obsidian.md'))
    assert main.evaluate('app.vault.adapter.basePath') == str(ROOT / 'vault')
    main.evaluate('() => {app.setting.close();app.vault.setConfig("settingsPopoutWindow",true);app.setting.open();app.setting.openTabById("radiprotocol");}')
    main.wait_for_timeout(250)
    settings = next(p for p in context.pages if p != main and 'Settings' in p.title())
    if len(sys.argv) > 2 and sys.argv[2] == 'explicit-focus':
        main.evaluate('''() => {
          const ws=require('@electron/remote').BrowserWindow.getAllWindows();
          ws.find(w=>!w.getTitle().startsWith('Settings -')).focus();
          ws.find(w=>w.getTitle().startsWith('Settings -')).focus();
        }''')
    settings.bring_to_front()
    field = settings.get_by_role('textbox',name='Protocol folder',exact=True)
    field.click()
    field.fill('Proto')
    settings.wait_for_timeout(120)
    result = {
        'label':label,
        'field':field.evaluate('e=>({active:e.isActiveElement(),docActive:e.doc.activeElement===e,shown:e.isShown(),owner:e.ownerDocument.title})'),
        'host':main.evaluate('''() => ({active:activeWindow.document.title,
          native:require('@electron/remote').BrowserWindow.getAllWindows().map(w=>({id:w.id,title:w.getTitle(),focus:w.isFocused()})),
          instanceCheck:app.setting.activeTab.containerEl.querySelector('input').isActiveElement.toString()})'''),
        'suggestions':settings.locator('.suggestion-item').all_text_contents(),
    }
    settings.screenshot(path=str(ROOT / (label + '-focus.png')))
    output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps(result,ensure_ascii=False,indent=2))
