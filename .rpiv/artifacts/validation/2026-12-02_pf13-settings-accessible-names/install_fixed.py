"""Install the approved local build only into this synthetic native fixture."""
import hashlib
import json
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parent
REPO = Path('/home/hermes/projects/protocol-former')
TARGET = ROOT / 'vault/.obsidian/plugins/radiprotocol'
with sync_playwright() as pw:
    browser = pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
    main = next(p for c in browser.contexts for p in c.pages if p.url.startswith('app://obsidian.md'))
    assert main.evaluate('app.vault.adapter.basePath') == str(ROOT / 'vault')
    main.evaluate('async () => {app.setting.close();await app.plugins.unloadPlugin("radiprotocol");}')
    hashes = {}
    for name in ['main.js','styles.css','manifest.json']:
        shutil.copy2(REPO/name,TARGET/name)
        assert (REPO/name).read_bytes() == (TARGET/name).read_bytes()
        hashes[name] = hashlib.sha256((TARGET/name).read_bytes()).hexdigest()
    main.evaluate('async () => {await app.plugins.loadPlugin("radiprotocol");}')
    main.wait_for_function('app.setting.pluginTabs.some(t=>t.id==="radiprotocol")')
    output = {'vault':str(ROOT/'vault'),'exactInstalledHashes':hashes,'hostTitle':main.title()}
    target = ROOT/'fixed-install.json'
    assert not target.exists(), target
    target.write_text(json.dumps(output,indent=2)+'\n')
    print(json.dumps(output,indent=2))
