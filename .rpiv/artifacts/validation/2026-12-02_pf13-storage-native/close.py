"""Read exact final state then quit only this isolated Obsidian host."""
import hashlib
import json
from host import DATA, REPO, ROOT, VAULT, host

launch=json.loads((ROOT/'launch.json').read_text())
info={}
for name,expected in launch['assets'].items():
    actual=(VAULT/'.obsidian/plugins/radiprotocol'/name).read_bytes()
    digest=hashlib.sha256(actual).hexdigest()
    assert digest==expected and actual==(REPO/name).read_bytes(),name
    info[name]={'sha256':digest,'bytes':len(actual)}
with host() as (_,page):
    state=page.evaluate('''() => ({title:document.title,versions:process.versions,
      settingsTab:app.setting.activeTab?.id,plugins:Object.keys(app.plugins.plugins),
      hooksRestored:!window.__pf13Apply&&!window.__pf13Namespace,vault:app.vault.adapter.basePath})''')
    assert state['hooksRestored'] and state['plugins']==['radiprotocol']
    state['assets']=info
    data=DATA.read_bytes()
    state['settingsSha256']=hashlib.sha256(data).hexdigest()
    with (ROOT/'final-settings.json').open('xb') as f:
        f.write(data)
    with (ROOT/'close-readback.json').open('x') as out:
        out.write(json.dumps(state,indent=2)+'\n')
    page.evaluate('() => {require("@electron/remote").app.quit();}')
