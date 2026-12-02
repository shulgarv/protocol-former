"""Read-only verifier for this durable synthetic ToggleComponent evidence."""
import collections
import hashlib
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
manifest = json.loads((ROOT/'evidence-manifest.json').read_text())
for relative, expected in manifest['files'].items():
    p = ROOT/relative
    assert p.is_file(), relative
    assert hashlib.sha256(p.read_bytes()).hexdigest() == expected['sha256'], relative
    assert p.stat().st_size == expected['bytes'], relative
rows = [json.loads(line) for line in (ROOT/'state-results.jsonl').read_text().splitlines()]
assert len(rows) == len({r['name'] for r in rows}) == 78
assert dict(collections.Counter(r['mode'] for r in rows)) == {'same-window':39,'popout':39}
assert all(r['result']=='OBSERVED' for r in rows)
checked_nodes = 0
ids = ['stock-false','stock-true','named-true','direct-true','html-true']
with zipfile.ZipFile(ROOT/'raw-ax.zip') as archive:
    assert archive.testzip() is None
    assert len(archive.namelist()) == len(rows)
    for row in rows:
        raw = json.loads(archive.read(row['mode']+'-'+row['phase']+'-ax.json'))
        raw = {n['backendDOMNodeId']:n for n in raw if n.get('role',{}).get('value')=='checkbox'}
        assert len(raw) == 5
        assert collections.Counter(a['id'] for a in row['ax']) == {id:1 for id in ids}
        assert collections.Counter(d['id'] for d in row['dom']) == {id:1 for id in ids}
        for ax in row['ax']:
            node = raw[ax['backendDOMNodeId']]
            assert not node.get('ignored', False)
            assert node.get('name',{}).get('value','') == ax['name']
            value = next(p['value']['value'] for p in node['properties'] if p['name']=='checked')
            assert value == ax['checked']
            dom = next(d for d in row['dom'] if d['id']==ax['id'])
            assert value == str(dom['checked']).lower()
            if dom['publicValue'] is not None:
                assert dom['visualEnabled'] == dom['publicValue']
            checked_nodes += 1
        expected_mismatches = [d['id'] for d in row['dom'] if d['publicValue'] is not None and d['publicValue']!=d['checked']]
        assert expected_mismatches == row['nativeMismatchIds']
        assert next(d for d in row['dom'] if d['id']=='html-true')['publicValue'] is None

for mode in ['same-window','popout']:
    subset = [r for r in rows if r['mode']==mode]
    assert subset[0]['phase']=='initial' and subset[0]['callbacks']==[]
    prior = []
    prior_values = {d['id']:d['publicValue'] for d in subset[0]['dom'] if d['publicValue'] is not None}
    for row in subset[1:]:
        assert row['callbacks'][:len(prior)]==prior
        target=row['target']
        current_values={d['id']:d['publicValue'] for d in row['dom'] if d['publicValue'] is not None}
        delta=int(target is not None and prior_values[target]!=current_values[target])
        assert len(row['callbacks'])==len(prior)+delta
        if delta:
            assert row['callbacks'][-1]=={'id':target,'value':current_values[target]}
        prior=row['callbacks']
        prior_values=current_values
    assert len(prior)==31
    initial=subset[0]
    assert initial['nativeMismatchIds']==['stock-true','named-true','direct-true']
    for id in ['stock-false','stock-true','named-true','direct-true']:
        sample=next(r for r in subset if r['phase']==id+'-set-true')
        dom=next(d for d in sample['dom'] if d['id']==id)
        assert dom['publicValue'] is True and dom['checked'] is False
    for phase, expected in [('html-mouse-false',False),('html-space-true',True)]:
        sample=next(r for r in subset if r['phase']==phase)
        assert next(d for d in sample['dom'] if d['id']=='html-true')['checked'] is expected

identity=json.loads((ROOT/'host-identity.json').read_text())
assert identity['apiVersion']=='1.15.1'
assert identity['plugins']==['pf13-toggle-probe']
assert json.loads((ROOT/'lifecycle.json').read_text())['hostExit']==0
assert not any(json.loads((ROOT/'lifecycle.json').read_text())['pidsAlive'].values())
summary={'verifiedFiles':len(manifest['files']),'uniqueObservations':len(rows),'byMode':dict(collections.Counter(r['mode'] for r in rows)),'rawAxCheckboxNodes':checked_nodes,'observationsWithMismatch':sum(bool(r['nativeMismatchIds']) for r in rows),'stateMismatches':sum(len(r['nativeMismatchIds']) for r in rows),'classification':'VERIFIED EVIDENCE, not accessibility PASS'}
print(json.dumps(summary,indent=2))
