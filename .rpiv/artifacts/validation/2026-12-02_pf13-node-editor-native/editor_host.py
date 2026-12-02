"""Synthetic-only real-host helpers; no source/production edits."""
import contextlib
import hashlib
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parent
VAULT=ROOT/'vault'
PATH=os.environ.get('PF13_EDITOR_PROTOCOL','Protocols/Editor.rp.json')
RUN=os.environ.get('PF13_EDITOR_RUN','')
MANAGED='Protocols/library/synthetic/1-0-0/Managed.rp.json'
PARENT='.rp-protocol-editor-modal-backdrop:not(.rp-protocol-editor-snippet-target-picker-backdrop) > .rp-protocol-editor-modal:not(.rp-protocol-editor-dirty-confirm)'
CONFIRM='.rp-protocol-editor-dirty-confirm'
CHILD='.rp-protocol-editor-snippet-target-picker-shell'

@contextlib.contextmanager
def host():
    with sync_playwright() as pw:
        browser=pw.chromium.connect_over_cdp('http://127.0.0.1:9233')
        page=next(p for c in browser.contexts for p in c.pages if p.url.startswith('app://obsidian.md'))
        assert page.evaluate('app.vault.adapter.basePath')==str(VAULT)
        assert page.evaluate('Object.keys(app.plugins.plugins)')==['radiprotocol']
        assert page.evaluate('app.workspace.getLeavesOfType("radiprotocol-protocol-editor").length')==1, 'Fixture requires exactly one native editor leaf'
        assert page.evaluate('process.versions.electron')=='43.8.9'
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.bring_to_front()
        page.evaluate('() => {require("@electron/remote").getCurrentWindow().focus();}')
        yield page
        assert not errors,errors

def data(path=PATH):
    return json.loads((VAULT/path).read_text())

def sha(path=PATH):
    return hashlib.sha256((VAULT/path).read_bytes()).hexdigest()

def value(id,key,path=PATH):
    return next(n for n in data(path)['nodes'] if n['id']==id)['fields'].get(key)

def focus(p):
    return p.evaluate('''() => {const e=document.activeElement;return {tag:e?.tagName,id:e?.id,cls:e?.className,text:e?.textContent?.slice(0,100),nodeId:e?.dataset?.nodeId,hostActive:e?.isActiveElement?.(),inParent:!!e?.closest('.rp-protocol-editor-modal'),html:e?.outerHTML?.slice(0,400)}}''')

def record(name,detail):
    ledger=ROOT/((RUN+'-' if RUN else '')+'editor-results.jsonl')
    prior=[json.loads(l)['name'] for l in ledger.read_text().splitlines()] if ledger.exists() else []
    assert name not in prior,name
    row={'name':name,'result':'PASS','detail':detail}
    with ledger.open('a') as f:f.write(json.dumps(row,ensure_ascii=False)+'\n')
    print(json.dumps(row,ensure_ascii=False),flush=True)

def open_node(p,id):
    assert p.locator(PARENT).count()==0
    node=p.locator('.rp-protocol-editor-node[data-node-id="'+id+'"]')
    node.focus() # Scenario setup, not an accepted Tab gesture.
    assert node.evaluate('e=>e.isActiveElement()')
    p.keyboard.press('Enter')
    p.wait_for_selector(PARENT)
    p.wait_for_timeout(60)
    return p.locator(PARENT)

def assert_node_focus(p,id):
    p.wait_for_function('''id => document.activeElement?.dataset.nodeId===id && document.activeElement.isActiveElement()''',arg=id,timeout=3000)
    return focus(p)

def ax(p,name):
    client=p.context.new_cdp_session(p)
    nodes=client.send('Accessibility.getFullAXTree')['nodes']
    client.detach()
    target=ROOT/((RUN or 'final')+'-'+name+'-ax.json')
    assert not target.exists(),target
    target.write_text(json.dumps(nodes,ensure_ascii=False,indent=2)+'\n')
    return [{'role':n.get('role',{}).get('value'),'name':n.get('name',{}).get('value',''),'properties':n.get('properties',[])} for n in nodes if not n.get('ignored')]

def load(p,path):
    assert p.locator(PARENT).count()==0
    p.evaluate('''async path=>{const leaf=app.workspace.getLeavesOfType('radiprotocol-protocol-editor')[0];await leaf.view.loadProtocol(path);}''',path)
    p.wait_for_selector('.rp-protocol-editor-node[data-node-id="q"]')

def release_fault(p):
    p.evaluate('''() => {const f=window.__pfEditorFault;if(f){app.vault.adapter.write=f.original;delete window.__pfEditorFault;}}''')
