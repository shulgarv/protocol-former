"""Install the verified fixed build only into this synthetic host; preserve receipts."""
from editor_host import *
import shutil
REPO=Path('/home/hermes/projects/protocol-former')
TARGET=VAULT/'.obsidian/plugins/radiprotocol'
with host() as p:
    assert p.locator(PARENT).count()==0
    assert p.evaluate('typeof window.__pfEditorFault')=='undefined'
    old={n:hashlib.sha256((TARGET/n).read_bytes()).hexdigest() for n in ['main.js','styles.css','manifest.json']}
    p.evaluate('async () => {app.setting.close();await app.plugins.unloadPlugin("radiprotocol");}')
    for name in old:
        shutil.copy2(REPO/name,TARGET/name)
        assert (TARGET/name).read_bytes()==(REPO/name).read_bytes()
    hashes={n:hashlib.sha256((TARGET/n).read_bytes()).hexdigest() for n in old}
    assert hashes['main.js']=='d1ec77ec4fd8658c0a0348946c2aa3cb011c49790851c968e4915fde534b0429'
    p.evaluate('async () => {await app.plugins.loadPlugin("radiprotocol");}')
    p.wait_for_function('app.setting.pluginTabs.some(t=>t.id==="radiprotocol")')
    assert p.evaluate('Object.keys(app.plugins.plugins)')==['radiprotocol']
    # Startup recovery legitimately cleans uncommitted managed namespaces.
    # Recreate only this known synthetic fixture AFTER it has completed.
    doc=json.loads((ROOT/'seed-document.json').read_text())
    doc.update(id='pf13-editor-managed-synthetic',title='Synthetic managed editor')
    p.evaluate('''async ({path,raw})=>{if(await app.vault.adapter.exists(path))throw Error('Refuse overwrite');let dir='';for(const part of path.split('/').slice(0,-1)){dir=dir?dir+'/'+part:part;if(!await app.vault.adapter.exists(dir))await app.vault.createFolder(dir);}await app.vault.create(path,raw);}''',{'path':MANAGED,'raw':json.dumps(doc,indent=2)+'\n'})
    assert sha(MANAGED)==json.loads((ROOT/'seed.json').read_text())['files'][MANAGED]
    p.evaluate('''async () => {const leaf=app.workspace.getLeaf(false);await leaf.setViewState({type:'radiprotocol-protocol-editor',active:true});await leaf.view.loadProtocol('Protocols/Editor-final.rp.json');}''')
    p.wait_for_selector('.rp-protocol-editor-node[data-node-id="q"]')
    receipt={'before':old,'installed':hashes,'vault':str(VAULT),'plugins':p.evaluate('Object.keys(app.plugins.plugins)'),'managedFixtureRecreatedAfterRecovery':sha(MANAGED)}
    (ROOT/'fixed-install.json').write_text(json.dumps(receipt,indent=2)+'\n')
    print(json.dumps(receipt,indent=2))
