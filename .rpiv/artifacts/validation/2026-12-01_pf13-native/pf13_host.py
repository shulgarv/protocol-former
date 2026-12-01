"""Local-only driver for the authorized synthetic Obsidian host."""
import contextlib
import json
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent

@contextlib.contextmanager
def host():
    with sync_playwright() as pw:
        browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
        page = next(p for c in browser.contexts for p in c.pages if p.url.startswith('app://obsidian.md'))
        actual = page.evaluate('app.vault.adapter.basePath')
        assert actual == str(ROOT / 'vault-current'), actual
        yield page
        # Disconnect only: do not close the native host between scenarios.


def state(page):
    return page.evaluate('''() => ({title:document.title, text:document.body.innerText,
      modals:[...document.querySelectorAll('.modal')].map(e=>e.innerText),
      inputs:[...document.querySelectorAll('input,textarea')].map(e=>({tag:e.tagName,placeholder:e.placeholder,value:e.value,cls:e.className})),
      plugins:Object.keys(app.plugins.plugins),
      focused:document.activeElement?.outerHTML?.slice(0,600)})''')


def record(name, result, detail):
    row = {'name': name, 'result': result, 'detail': detail}
    with (ROOT / 'native-results.jsonl').open('a') as f:
        f.write(json.dumps(row, ensure_ascii=False) + '\n')
    print(json.dumps(row, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    import sys
    with host() as p:
        op = sys.argv[1] if len(sys.argv)>1 else 'state'
        if op == 'eval':
            print(json.dumps(p.evaluate(sys.argv[2]), ensure_ascii=False, indent=2))
        elif op == 'click':
            p.locator(sys.argv[2]).click()
            p.wait_for_timeout(200)
            print(json.dumps(state(p), ensure_ascii=False, indent=2))
        elif op == 'key':
            p.keyboard.press(sys.argv[2])
            p.wait_for_timeout(200)
            print(json.dumps(state(p), ensure_ascii=False, indent=2))
        elif op == 'shot':
            p.screenshot(path=str(ROOT / sys.argv[2]))
            print(str(ROOT / sys.argv[2]))
        else:
            print(json.dumps(state(p), ensure_ascii=False, indent=2))
