"""Read-only durable verifier; does not launch Obsidian or mutate a vault."""
import collections
import hashlib
import json
import re
import zipfile
from pathlib import Path
ROOT=Path(__file__).resolve().parent
manifest=json.loads((ROOT/'evidence-manifest.json').read_text())
for name,expected in manifest['files'].items():
    p=ROOT/name
    assert p.is_file(),name
    assert p.stat().st_size==expected['bytes'],name
    assert hashlib.sha256(p.read_bytes()).hexdigest()==expected['sha256'],name
rows=[json.loads(line) for line in (ROOT/'fixed3-editor-results.jsonl').read_text().splitlines()]
assert len(rows)==len({r['name'] for r in rows})==28
assert all(r['result']=='PASS' for r in rows)
assert dict(collections.Counter(r['name'].split('/')[0] for r in rows))=={'question':16,'snippet':8,'managed':4}
summary=json.loads((ROOT/'fixed3-summary.json').read_text())
assert summary['uniquePassObservations']==28 and len(summary['steps'])==5
assert all(s['exit']==0 for s in summary['steps'])
from_logs=[]
for step in summary['steps']:
    text=(ROOT/('fixed3-'+step['script'].removesuffix('.py')+'.log')).read_text()
    assert 'Traceback' not in text
    from_logs.extend(json.loads(l) for l in text.splitlines() if l.startswith('{'))
assert from_logs==rows
by_name={r['name']:r['detail'] for r in rows}
f=by_name['question/genuine-backdrop-dirty-confirm-cancel']['focus']
assert f['inParent'] and f['hostActive'] and f['cls']=='rp-protocol-editor-modal-close'
for name in ['managed/native-save-denied-zero-file-writes','managed/native-delete-denied-no-confirmation-or-write','managed/discard-draft-focus-return-file-unchanged']:
    assert by_name[name]['attempts']==0
before=json.loads((ROOT/'backdrop-cancel-focus-before.json').read_text())
after=json.loads((ROOT/'backdrop-cancel-focus-after.json').read_text())
assert before['result']=='OBSERVED_DEFECT' and before['focusAfterCancel']['inParent'] is False
assert after['result']=='PASS' and after['focusAfterCancel']['inParent'] is True
assert before['draftRetained'] and after['draftRetained']
assert any(n['role']=='button' and n['name']=='Close' for n in after['focusedAX'])

with zipfile.ZipFile(ROOT/'raw-ax.zip') as z:
    assert z.testzip() is None
    assert len(z.namelist())==manifest['rawAxMembers']==21
    requirements={
      'fixed3-question-initial-ax.json':[('dialog','Edit Node'),('textbox','Question text')],
      'fixed3-question-dirty-confirm-ax.json':[('dialog','Save changes to this node?')],
      'fixed3-snippet-child-initial-ax.json':[('dialog','Choose snippet target'),('group','Snippet target')],
      'fixed3-managed-save-denied-ax.json':[('dialog','Edit Node')],
    }
    for filename,pairs in requirements.items():
        nodes=json.loads(z.read(filename))
        names={(n.get('role',{}).get('value'),n.get('name',{}).get('value')) for n in nodes if not n.get('ignored')}
        assert all(pair in names for pair in pairs),(filename,pairs)
comparison=json.loads((ROOT/'fixed3-backdrop-content-comparison.json').read_text())
diffs=[k for k in set(comparison['before'])|set(comparison['after']) if comparison['before'].get(k)!=comparison['after'].get(k)]
assert set(diffs)==set(comparison['changedKeys'])<= {'viewport','updatedAt'}
gated=json.loads((ROOT/'fixed3-gated-write-classification.json').read_text())
assert [x for x in gated['operations'] if x['kind']=='node-edit']==[{'kind':'node-edit','q':'SYNTHETIC_QUESTION_GATED_D'}]
assert gated['attempts']==gated['successful']==len(gated['operations'])
seed=json.loads((ROOT/'fixed3-seed-document.json').read_text())
final=json.loads((ROOT/'final-protocol.json').read_text())
assert [n['id'] for n in seed['nodes']]==[n['id'] for n in final['nodes']]
for id in ['start','a']:
    assert next(n for n in seed['nodes'] if n['id']==id)==next(n for n in final['nodes'] if n['id']==id)
assert next(n for n in final['nodes'] if n['id']=='q')['fields']['questionText']=='SYNTHETIC_QUESTION_GATED_D'
assert next(n for n in final['nodes'] if n['id']=='s')['fields']['snippetPath']=='Beta.md'
initial=json.loads((ROOT/'seed.json').read_text())
assert hashlib.sha256((ROOT/'final-managed-protocol.json').read_bytes()).hexdigest()==initial['files']['Protocols/library/synthetic/1-0-0/Managed.rp.json']
identity=json.loads((ROOT/'host-final.json').read_text())
assert identity['plugins']==['radiprotocol'] and identity['modalCount']==0 and identity['fault']=='undefined'
assert identity['assets']['main.js']['sha256']=='d1ec77ec4fd8658c0a0348946c2aa3cb011c49790851c968e4915fde534b0429'
assert identity['assets']['main.js']['bytes']==624669
assert identity['boundedUnsavedSentinelScan']['hits']=={}
assert len(identity['boundedUnsavedSentinelScan']['files'])==7
life=json.loads((ROOT/'lifecycle.json').read_text())
assert life['hostExit']==0 and not any(life['pidsAlive'].values()) and life['finalProtocolHashUnchangedAfterQuit']
red=(ROOT/'focus-red.log').read_text()
assert '4 failed | 122 passed (126)' in red
assert '126 passed (126)' in (ROOT/'focus-green.log').read_text()
full=(ROOT/'check-release-final.log').read_text()
assert '2016 passed | 2 skipped (2018)' in full
assert 'Local prerequisites passed' in full
print(json.dumps({'verifiedEvidenceFiles':len(manifest['files']),'uniqueFinalNativePassObservations':len(rows),'byArea':summary['byArea'],'rawAxSnapshots':manifest['rawAxMembers'],'focusedTests':126,'fullTestsPassed':2016,'optInSkipped':2,'nativeFocusDefectBefore':True,'nativeFocusFixedAfter':True,'scope':'Bounded EN current-host subset, not complete PF13 or publication readiness'},indent=2))
