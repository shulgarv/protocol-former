"""Read-only validation of the frozen PF13 target-delete evidence."""
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parent


def raw(path):
    return (ROOT/path).read_bytes()


def load(path):
    return json.loads(raw(path))


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    manifest=load('evidence-manifest.json')
    for name,want in manifest.items():
        data=raw(name)
        assert want=={'bytes':len(data),'sha256':sha(data)},name
    summary=load('summary.json')
    run=summary['run']
    ledger=raw(f'{run}/results.jsonl')
    assert raw(f'{run}.log')==ledger
    rows=list(map(json.loads,ledger.splitlines()))
    expected=['floating-ready','floating-queued','sidebar-ready','sidebar-queued']
    assert [r['name'] for r in rows]==summary['cases']==expected
    assert len({r['name'] for r in rows})==summary['nativePassed']==len(expected)
    files={}
    for row in rows:
        name=row['name']
        target=row['paths']['target']
        decoy=row['paths']['decoy']
        key=f'{run}-{name}'
        assert row['result']=='PASS' and row==load(f'{run}/{name}.json')
        assert f"{row['mode']}-{row['phase']}"==name
        obs=row['observations']
        bound,control,before,after,final=(obs[k] for k in ('bound','control','beforeTrash','afterTrash','final'))
        assert bound['mounted'] and bound['sameTargetObject'] and bound['registered'] and bound['listenerAttached']
        assert bound['runnerLeafPresent']==(row['mode']=='sidebar')
        assert control['mutations']==[[method,target] for method in ('editor.replaceRange','vault.modify','adapter.write')]
        assert control['locks']==[{'path':target,'finished':True}]
        assert before['active']==after['active']==final['active']==decoy and before['registered']
        assert after['events']==[{'path':target,'originalTarget':True}] and not after['indexedTarget']
        assert after['mutations']==final['mutations']==[]
        assert all(not ob[k] for ob in (after,final) for k in ('registered','listenerAttached','mounted','runnerLeafPresent','roots'))
        decoy_bytes=f'TEST_DECOY {key}\n'.encode()
        for ob in (bound,control,before,after,final):
            recorded=[l for l in ob['workspace'] if l['path']==decoy]
            assert recorded==[{'id':bound['decoyLeafId'],'path':decoy,'text':decoy_bytes.decode()}]
        save,=final['saveCalls']
        assert final['saveCalls']==after['saveCalls'] and save['path']==target and save['trashing']
        assert any('onUnloadFile (app://obsidian.md/app.js:' in frame for frame in save['stack'])
        assert raw(f'{run}/{name}-decoy.bytes')==decoy_bytes
        trash=raw(f'{run}/{name}-trash.bytes')
        assert trash==(f'TEST_TARGET {key}\n'+row['control']).encode()
        assert row['pending'].encode() not in trash
        scope={'decoy':decoy,'trash':'.trash/'+target,'protocol':row['paths']['protocol']}
        if row['phase']=='queued':
            queued=obs['queued']; replacement=obs['replacementBeforeRelease']
            assert queued['locks']==[{'path':target,'finished':False}] and queued['writing']
            assert row['pending'] in queued['pending'] and queued['mutations']==[]
            assert after['writing'] and replacement['writing'] and replacement['indexedTarget'] and not replacement['sameTargetObject']
            assert replacement['mutations']==[['adapter.write',target]]
            assert final['locks']==[{'path':target,'finished':True}] and not final['writing'] and not final['sameTargetObject']
            assert raw(f'{run}/{name}-replacement.bytes')==row['replacement'].encode()
            assert row['pending'].encode() not in row['replacement'].encode()
            scope['replacement']=target
        else:
            assert not final['indexedTarget'] and not final['locks'] and not final['writing']
        for kind,path in scope.items():
            digest=sha(raw(f'{run}/{name}-{kind}.bytes'))
            assert row['sha256'][kind]==digest
            files[path]=digest
    assert files==summary['shutdown']['unchangedFiles']
    assert all(summary['shutdown'][k] for k in ('hostPidGone','xvfbPidGone','port9233Free'))
    with ZipFile(ROOT/'raw-ax.zip') as archive:
        assert archive.testzip() is None
        assert set(archive.namelist())=={f'{name}-after-ax.json' for name in expected}
        for row in rows:
            nodes=json.loads(archive.read(f'{row["name"]}-after-ax.json'))['nodes']
            visible=[n.get('name',{}).get('value','') for n in nodes if not n['ignored']]
            assert any(row['paths']['decoy'].removesuffix('.md') in str(text) for text in visible)
            assert '1 Submit synthetic pending output' not in visible
    close=load('close-readback.json')
    assert close['title'].endswith('Obsidian 1.15.1') and close['plugins']==['radiprotocol']
    assert not any(close[k] for k in ('activeProbe','floating','sidebar','sidebarLeaves','roots'))
    assert {k:v['sha256'] for k,v in close['assets'].items()}==load('launch.json')['assets']
    assert load('host-exit.json')=={'hostExit':0}
    assert b'116 passed (116)' in raw('focused.log')
    assert b'2016 passed | 2 skipped (2018)' in raw('check-release.log')
    print(f'{len(manifest)} frozen files verified: {len(expected)} final PASS, 4 AX trees, {len(files)} post-shutdown readbacks.')


if __name__=='__main__':
    main()
