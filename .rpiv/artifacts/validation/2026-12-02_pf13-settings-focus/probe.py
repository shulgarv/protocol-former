"""Read/drive only the scoped synthetic Obsidian host, never real vaults."""
import json
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
with sync_playwright() as pw:
    browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
    pages = [p for c in browser.contexts for p in c.pages]
    main = next(p for p in pages if p.url.startswith('app://obsidian.md'))
    assert main.evaluate('app.vault.adapter.basePath') == str(ROOT / 'vault')
    page = next((p for p in pages if p != main and 'Settings' in p.title()), main) if sys.argv[1] == 'settings' else main
    if len(sys.argv) > 2:
        print(json.dumps(page.evaluate(sys.argv[2]), ensure_ascii=False, indent=2))
    else:
        print(json.dumps([{'url': p.url, 'title': p.title(), 'text': p.locator('body').inner_text()[:10000]} for p in pages], ensure_ascii=False, indent=2))
