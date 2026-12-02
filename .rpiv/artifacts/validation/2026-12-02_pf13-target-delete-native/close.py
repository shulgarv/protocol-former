"""Read exact isolated target-delete host state, then quit it gracefully."""
import hashlib
import json
from host import ROOT, VAULT, REPO, host

launch=json.loads((ROOT/'launch.json').read_text())
verified={}
for name,sha in launch['assets'].items():
    actual=(VAULT/'.obsidian/plugins/radiprotocol'/name).read_bytes()
    assert hashlib.sha256(actual).hexdigest()==sha and actual==(REPO/name).read_bytes(),name
    verified[name]={'sha256':sha,'bytes':len(actual)}
with host() as (_,page):
    state=page.evaluate('''() => {
      const p=app.plugins.plugins.radiprotocol;
      return {title:document.title,versions:process.versions,plugins:Object.keys(app.plugins.plugins),
              vault:app.vault.adapter.basePath,activeProbe:!!window.__pf13Delete,
              floating:p.inlineRunners.size,sidebar:p.sidebarRunnersByNote.size,
              sidebarLeaves:app.workspace.getLeavesOfType('radiprotocol-sidebar-runner').length,
              roots:document.querySelectorAll('.rp-runner-session-root').length};
    }''')
    assert not any(state[k] for k in ('activeProbe','floating','sidebar','sidebarLeaves','roots')),state
    assert state['plugins']==['radiprotocol']
    state['assets']=verified
    with (ROOT/'close-readback.json').open('x') as out:
        out.write(json.dumps(state,indent=2)+'\n')
    page.evaluate('() => {require("@electron/remote").app.quit();}')
