"""Final bounded native run on a new document; no prior evidence overwritten."""
import collections
import os
import subprocess
import sys
from editor_host import *
FINAL_PATH=os.environ.get('PF13_EDITOR_FINAL_PATH','Protocols/Editor-final.rp.json')
RUN_NAME=os.environ.get('PF13_EDITOR_FINAL_RUN','accepted')
assert not (ROOT/(RUN_NAME+'-editor-results.jsonl')).exists()
with host() as p:
    assert p.locator(PARENT).count()==0
    doc=json.loads((ROOT/'seed-document.json').read_text())
    doc['id']='pf13-editor-final-synthetic'
    p.evaluate('''async ({path,raw})=>{if(await app.vault.adapter.exists(path))throw Error('Refuse fixture overwrite');await app.vault.create(path,raw);}''',{'path':FINAL_PATH,'raw':json.dumps(doc,indent=2)+'\n'})
    load(p,FINAL_PATH)
    p.wait_for_timeout(650)
    (ROOT/(RUN_NAME+'-seed-document.json')).write_text((VAULT/FINAL_PATH).read_text())

env={**os.environ,'PF13_EDITOR_RUN':RUN_NAME,'PF13_EDITOR_PROTOCOL':FINAL_PATH,'OBSIDIAN_DEV_VAULT_COPY':'0','PROTOCOL_FORMER_TEST_PROTOCOL_PATH':''}
steps=['check_editor_lifecycle.py','check_editor_rejection_only.py','check_editor_gated_recheck.py','check_editor_child.py','check_editor_readonly.py']
exits=[]
for step in steps:
    target=ROOT/(RUN_NAME+'-'+step.removesuffix('.py')+'.log')
    assert not target.exists()
    with target.open('w') as log:
        result=subprocess.run([sys.executable,str(ROOT/step)],env=env,stdout=log,stderr=subprocess.STDOUT)
    exits.append({'script':step,'exit':result.returncode})
    print(step,'exit',result.returncode,flush=True)
    if result.returncode:
        print(target.read_text(),flush=True)
        raise SystemExit(result.returncode)
rows=[json.loads(l) for l in (ROOT/(RUN_NAME+'-editor-results.jsonl')).read_text().splitlines()]
assert len(rows)==len({r['name'] for r in rows})==28,len(rows)
assert all(r['result']=='PASS' for r in rows)
summary={'run':RUN_NAME,'protocol':FINAL_PATH,'steps':exits,'uniquePassObservations':len(rows),'byArea':dict(collections.Counter(r['name'].split('/')[0] for r in rows)),'limits':'Bounded EN node-editor checks, not full PF13, real screen reader, physical sync or minimum-host compatibility'}
(ROOT/(RUN_NAME+'-summary.json')).write_text(json.dumps(summary,indent=2)+'\n')
print(json.dumps(summary,indent=2))
