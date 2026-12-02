"""Bounded native diagnostics; asserts the synthetic vault before every action."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent
with sync_playwright() as pw:
    browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
    main = next(p for c in browser.contexts for p in c.pages if p.url.startswith('app://obsidian.md'))
    assert main.evaluate('app.vault.adapter.basePath') == str(ROOT / 'vault')
    settings = next(p for c in browser.contexts for p in c.pages if 'Settings' in p.title())
    errors = []
    for p in [main, settings]:
        p.on('pageerror', lambda e: errors.append(str(e)))
    field = settings.get_by_role('textbox', name='Protocol folder', exact=True)
    field.fill('Proto')
    settings.wait_for_timeout(300)
    print('BEFORE', json.dumps({'main':main.locator('.suggestion-container').count(), 'settings':settings.locator('.suggestion-container').count(), 'errors':errors}))
    settings.screenshot(path=str(ROOT / 'before-popout.png'))
    # Synthetic-only probe plugin exposes the host API for read-only inspection.
    diag = ROOT / 'vault/.obsidian/plugins/pf13-diagnostics'
    diag.mkdir(exist_ok=True)
    (diag / 'main.js').write_text('const obs = require("obsidian"); module.exports = class extends obs.Plugin { onload() { window.__pf13Obs = obs; } onunload() { delete window.__pf13Obs; } };\n')
    print(json.dumps(main.evaluate('''async () => {
      app.plugins.manifests['pf13-diagnostics']={id:'pf13-diagnostics', name:'PF13 synthetic diagnostics', version:'0.0.0',minAppVersion:'1.7.2',isDesktopOnly:true,dir:'.obsidian/plugins/pf13-diagnostics'};
      await app.plugins.loadPlugin('pf13-diagnostics');
      const C=__pf13Obs.AbstractInputSuggest;
      return {code:C.toString(),proto:Object.getOwnPropertyNames(C.prototype).map(k=>[k,typeof C.prototype[k]==='function'?C.prototype[k].toString():''])};
    }'''), ensure_ascii=False, indent=2))
