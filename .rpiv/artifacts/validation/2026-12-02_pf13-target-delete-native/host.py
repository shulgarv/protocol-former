"""Attach only to the explicitly isolated synthetic Obsidian vault."""
from contextlib import contextmanager
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent
VAULT = ROOT / 'vault'
DATA = VAULT / '.obsidian/plugins/radiprotocol/data.json'
REPO = Path('/home/hermes/projects/protocol-former')

@contextmanager
def host():
    with sync_playwright() as pw:
        browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9233', timeout=5000)
        context, = browser.contexts
        page, = [p for p in context.pages if p.url.startswith('app://obsidian.md/index.html')]
        assert page.evaluate('app.vault.adapter.basePath') == str(VAULT)
        assert page.title().endswith('Obsidian 1.15.1'), page.title()
        page.set_default_timeout(5000)
        yield context, page
