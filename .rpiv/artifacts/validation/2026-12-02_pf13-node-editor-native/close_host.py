"""Read exact final synthetic state/assets, then gracefully quit only that host."""
from editor_host import *
REPO=Path('/home/hermes/projects/protocol-former')
with host() as p:
    p.wait_for_timeout(650)
    state=p.evaluate('''() => ({title:document.title,versions:process.versions,plugins:Object.keys(app.plugins.plugins),vault:app.vault.adapter.basePath,
      protocol:app.workspace.getLeavesOfType('radiprotocol-protocol-editor')[0].view.protocolPath,
      modalCount:document.querySelectorAll('.rp-protocol-editor-modal').length,fault:typeof window.__pfEditorFault,
      storeUpdate:String(app.plugins.plugins.radiprotocol.protocolDocumentStore.update),adapterWrite:String(app.vault.adapter.write)})''')
    assert state['modalCount']==0 and state['fault']=='undefined'
    assert 'f.operations' not in state['storeUpdate'] and 'f.attempts' not in state['adapterWrite']
    assert state['protocol']=='Protocols/Editor-fixed3.rp.json'
    assets={}
    for name in ['main.js','styles.css','manifest.json']:
        built=(REPO/name).read_bytes()
        installed=(VAULT/'.obsidian/plugins/radiprotocol'/name).read_bytes()
        assert built==installed,name
        assets[name]={'sha256':hashlib.sha256(built).hexdigest(),'bytes':len(built)}
    state['assets']=assets
    state['finalProtocolSha256']=sha(state['protocol'])
    state['managedProtocolSha256']=sha(MANAGED)
    assert state['managedProtocolSha256']==json.loads((ROOT/'seed.json').read_text())['files'][MANAGED]
    (ROOT/'final-protocol.json').write_bytes((VAULT/state['protocol']).read_bytes())
    (ROOT/'final-managed-protocol.json').write_bytes((VAULT/MANAGED).read_bytes())
    markers=['SYNTHETIC_QUESTION_DIRTY_CANCEL','SYNTHETIC_QUESTION_BACKDROP_DIRTY','SYNTHETIC_QUESTION_NEWER_C','SYNTHETIC_QUESTION_NEWER_E','SYNTHETIC_MANAGED_MUST_NOT_SAVE','SYNTHETIC_BACKDROP_CANCEL_FOCUS_DRAFT']
    files=sorted(f for f in (VAULT/'.obsidian').rglob('*.json') if f.is_file())
    hits={str(f.relative_to(VAULT)):[m for m in markers if m in f.read_text()] for f in files}
    hits={f:ms for f,ms in hits.items() if ms}
    assert not hits,hits
    state['boundedUnsavedSentinelScan']={'files':[str(f.relative_to(VAULT)) for f in files],'markers':markers,'hits':hits,'scope':'Only enumerated synthetic settings/workspace JSON, not exhaustive persistence or app-shutdown guarantee'}
    (ROOT/'host-final.json').write_text(json.dumps(state,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:state[k] for k in ['title','plugins','protocol','modalCount','fault','assets','boundedUnsavedSentinelScan']},indent=2))
    # Quit is separate from the scenario context; CDP may close immediately.
    p.evaluate('() => {require("@electron/remote").app.quit();}')
