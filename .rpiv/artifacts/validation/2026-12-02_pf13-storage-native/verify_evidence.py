"""Read-only verification of the frozen PF13 storage evidence (not a UI rerun)."""
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent


def raw(rel):
    return (ROOT / rel).read_bytes()


def load(rel):
    return json.loads(raw(rel))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    manifest=load('evidence-manifest.json')
    for rel, evidence in manifest.items():
        data=raw(rel)
        assert evidence=={'bytes':len(data),'sha256':sha(data)},rel
    summary=load('summary.json')
    specs={
        'apply1': ['prewrite-rejection','prewrite-keyboard-retry',
                   'postwrite-rejection-unknown-outcome','retry-forces-save-of-old-in-memory-roots',
                   'rebuild-rejection-after-save','rebuild-only-retry',
                   'gated-save-rerender-no-duplicate-and-newer-draft'],
        'namespace1': ['old-package-local-install',
                       'protocol-root-installed-and-interrupted-namespaces',
                       'snippet-root-installed-and-interrupted-namespaces',
                       'both-roots-installed-and-interrupted-namespaces',
                       'new-package-installs-only-under-new-roots'],
    }
    rows={}
    for run,names in specs.items():
        ledger=raw(f'{run}/results.jsonl')
        assert ledger==raw(f'{run}.log'),run
        rows[run]=list(map(json.loads,ledger.splitlines()))
        assert [row['name'] for row in rows[run]]==names
        assert all(row['result']=='PASS' for row in rows[run])
        assert summary['runs'][run]=={'passed':len(names),'names':names}
    assert len({name for names in specs.values() for name in names})==summary['totalPassed']==12

    baseline=raw('apply1/data-baseline.json')
    assert baseline==raw('apply1/data-pre-rejected.json')
    assert raw('apply1/data-pre-retry.json')==raw('apply1/data-post-restore.json')
    assert raw('apply1/data-rebuild-failed.json')==raw('apply1/data-rebuild-retry.json')==raw('apply1/data-gated-during.json')
    apply=rows['apply1']
    files=['pre-rejected','pre-retry','post-rejected','post-restore','rebuild-failed','rebuild-retry','gated-complete']
    for row,name in zip(apply,files):
        data=raw(f'apply1/data-{name}.json')
        parsed=json.loads(data)
        assert row['disk']=={'roots':[parsed[k] for k in ('protocolFolderPath','snippetFolderPath')], 'sha256':sha(data)}
        assert row['state']['coherent']
    assert apply[0]['message']==apply[2]['message'] and 'disk result is unknown' in apply[2]['message']
    assert apply[2]['disk']['roots']!=apply[2]['state']['memory']==apply[2]['state']['service']
    assert apply[2]['state']['memory']==apply[3]['disk']['roots'] and apply[2]['state']['write']+1==apply[3]['state']['write']
    assert apply[4]['state']['oldService'] and apply[4]['state']['oldClient']
    assert apply[4]['state']['memory']!=apply[4]['state']['service']
    assert apply[4]['state']['write']==apply[5]['state']['write']
    assert apply[4]['state']['rebuild']+1==apply[5]['state']['rebuild']
    assert apply[5]['state']['memory']==apply[5]['state']['service']
    assert apply[6]['draft']!=apply[6]['disk']['roots']
    with ZipFile(ROOT/'raw-ax.zip') as archive:
        assert archive.testzip() is None
        bindings={'pre-rejected-ax.json':apply[0]['message'],'rebuild-failed-ax.json':apply[4]['message']}
        assert set(archive.namelist())==set(bindings)
        for name,message in bindings.items():
            nodes={n['nodeId']:n for n in json.loads(archive.read(name))['nodes']}
            assert any(n.get('role',{}).get('value')=='status' and not n['ignored'] and
                       any(nodes[c].get('name',{}).get('value')==message for c in n.get('childIds',[]))
                       for n in nodes.values()),name

    original=load('namespace1/original-tree.json')
    final=load('namespace1/final-tree.json')
    assert all(final.get(path)==digest for path,digest in original.items())
    for case in rows['namespace1'][1:-1]:
        report=case['details']
        assert case['persistedTreeUnchanged'] and report['removals']==[]
        assert report['scans']==['.radiprotocol/library/transactions']
        assert report['before']==report['after']
        assert report['uninstall']['status']==report['duplicate']['status']=='failed'
        recovery=report['recovery']
        assert recovery['committed']==recovery['rolledBack']==recovery['orphansCleaned']==recovery['orphanCleanupFailed']==[]
        assert len(recovery['rollbackFailed'])==1 and 'quarantined' in recovery['rollbackFailed'][0]['reason']
    for case in (rows['namespace1'][0],rows['namespace1'][-1]):
        paths=case['paths']
        for item, ext in (('protocol','json'),('snippet','md'),('marker','json')):
            data=raw(f'namespace1/{case["name"]}-{item}.{ext}')
            assert sha(data)==case['sha256'][item]==final[paths[item]]
        marker=load(f'namespace1/{case["name"]}-marker.json')
        assert marker['protocolPath']==paths['protocol'] and marker['snippetNamespace']==paths['namespace']
        assert marker['protocolSha256']==case['sha256']['protocol']
        assert marker['snippetFiles'][0]['sha256']==case['sha256']['snippet']
    new=rows['namespace1'][-1]['paths']
    assert set(final)-set(original)=={new[key] for key in ('protocol','snippet','marker')}
    journal=load('namespace1/interrupted-journal.json')
    interrupted_marker=journal['entries'][-1]['path']
    assert journal['entries'][-1]['kind']=='marker' and interrupted_marker not in final
    for entry,item,ext in zip(journal['entries'],('snippet','protocol'),('md','json')):
        assert entry['kind']=='owned' and sha(raw(f'namespace1/interrupted-{item}.{ext}'))==original[entry['path']]

    close=load('close-readback.json')
    assert close['title'].endswith('Obsidian 1.15.1') and close['hooksRestored'] and close['plugins']==['radiprotocol']
    assert load('host-exit.json')=={'hostExit':0}
    assert all(summary['shutdown'][k] for k in ('hostPidGone','xvfbPidGone','port9233Free','settingsUnchanged'))
    assert close['settingsSha256']==sha(raw('final-settings.json'))
    assert {k:v['sha256'] for k,v in close['assets'].items()}==load('launch.json')['assets']
    assert b'141 passed (141)' in raw('focused.log')
    assert b'2016 passed | 2 skipped (2018)' in raw('check-release.log')
    print(f'{len(manifest)} frozen files verified; 12 unique PASS, 2 AX trees, exact persisted readbacks and recorded shutdown.')


if __name__=='__main__':
    main()
