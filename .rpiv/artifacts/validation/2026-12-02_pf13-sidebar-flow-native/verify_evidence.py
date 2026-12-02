"""Read-only verification of the frozen PF13 evidence, not a live Obsidian run."""
import argparse
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parent
MANIFEST = 'evidence-manifest.json'
CASES = ('ordinary-launch','clean-completion','explicit-start','entry-and-history',
         'loop-empty-and-multiline','file-snippet-fill','dirty-completion')
CHECK = ('Check synthetic section','Check synthetic ending')
AX_NAMES = {
    'explicit-start': (('textbox','Enter standalone synthetic answer'),),
    'history-back': (('textbox','Enter standalone synthetic answer'),('button','Redo (X / Ctrl+→)')),
    'loop-blank': (('textbox','Enter synthetic loop item'),('alert','')),
    'snippet-before-submit': (('textbox','Synthetic value'),('button','Confirm')),
    'explicit-dirty-checked': tuple(('checkbox',label) for label in CHECK),
}


def load(name):
    return json.loads((ROOT/name).read_text())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def verify(commit):
    manifest=load(MANIFEST)
    files={str(p.relative_to(ROOT)) for p in ROOT.rglob('*') if p.is_file()}-{MANIFEST}
    assert files==set(manifest),files^set(manifest)
    prefix=subprocess.check_output(['git','rev-parse','--show-prefix'],cwd=ROOT,text=True).strip() if commit else ''
    for name in sorted(files|{MANIFEST}):
        data=(ROOT/name).read_bytes()
        if name!=MANIFEST:
            assert manifest[name]==dict(size=len(data),sha256=sha(data)),name
        if commit:
            assert subprocess.check_output(['git','show',f'{commit}:{prefix}{name}'],cwd=ROOT)==data,name

    fixture=load('fixture.json'); identity=load('identity.json')
    launch=load('fresh-launch.json'); live=load('fresh-host.json')
    assert identity['source']=='4990aaffcbab9bbc1c58c54a8eb80bc4ec7089bd'
    assert identity['run']==fixture['run']=='pf13-sidebar-flow.OaNKKN'
    assert identity['archiveSha']=='acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70'
    assert live['title'].endswith('Obsidian 1.15.1') and live['electron']=='43.8.9' and live['chrome']=='150.0.7871.250'
    assert live['sidebar'] is True and live['plugins']==['radiprotocol']
    assert launch['vault']==live['vault'] and launch['vault'].endswith(f"/{identity['run']}/sidebar/vault")
    assert load('fresh-exit.json')==dict(hostExit=0,cdpFree=True,ownedPidsGone=True,actionsCompleted=True,cleanup='renderer app.quit cleanup')
    assert (ROOT/'native-run.log').read_bytes()==(ROOT/'results.jsonl').read_bytes()
    records=[json.loads(line) for line in (ROOT/'results.jsonl').read_text().splitlines()]
    assert tuple(r['case'] for r in records)==CASES==tuple(identity['planned'])
    assert all(r['verdict']=='PASS' for r in records)
    ordinary,clean,start,history,loop,snippet,dirty=records

    base=fixture['base']; notes=fixture['notes']; entry=base['fromNode']+'SYNTHETIC_ENTRY_LINE_1\nSYNTHETIC_ENTRY_LINE_2'
    item=entry+'\nSYNTHETIC_LOOP_LINE_1\nSYNTHETIC_LOOP_LINE_2'; rendered=item+'\nSNIPPET SYNTHETIC_FIELD_VALUE END'
    final=dict(ordinary=base['ordinary']+'SYNTHETIC_ORDINARY_END',fromNode=rendered+'\nSYNTHETIC_FINAL_END')
    assert set(base)==set(notes)==set(final)=={'ordinary','fromNode'} and fixture['expected']==final
    assert start['rows']==['Alternate synthetic question','Resume at synthetic answer'] and start['selected']==start['rows'][1]
    assert history['draft']==dirty['draft']==['SYNTHETIC_DRAFT_LINE_NEVER_INSERTED','SYNTHETIC_PENDING_DRAFT_NEVER_INSERTED']
    assert snippet['preview']=='SNIPPET SYNTHETIC_FIELD_VALUE END' and not dirty['pageErrors']
    for seen,layers,depth,redo in ((history['loop'],2,1,False),(history['boundary'],1,0,True),
                                    (history['back'],0,0,True),(history['redoBoundary'],1,0,True),
                                    (history['redo'],2,1,False)):
        state=seen['state']
        assert (state['undo'],state['loopDepth'],state['canRedo'],state['dirty'])==(layers,depth,redo,True)
    assert clean['partial']['state']['checked']==[0] and not clean['partial']['state']['dirty']
    assert dirty['dirty']['state']['checked']==dirty['cleared']['state']['checked']==[0,1]
    assert dirty['dirty']['state']['dirty'] and not dirty['cleared']['state']['dirty']

    matrix=(
        (ordinary['start'],'ordinary',base['ordinary'],'at-node','first'),
        (clean['complete'],'ordinary',final['ordinary'],'complete',None),
        (clean['partial'],'ordinary',final['ordinary'],'complete',None),
        (clean['closed'],'ordinary',final['ordinary'],None,None),
        (start['start'],'fromNode',base['fromNode'],'at-node','entry'),
        (history['typed'],'fromNode',base['fromNode'],'at-node','entry'),
        (history['loop'],'fromNode',entry,'awaiting-loop-pick','loop'),
        (history['boundary'],'fromNode',entry,'awaiting-loop-pick','loop'),
        (history['back'],'fromNode',entry,'at-node','entry'),
        (history['redoBoundary'],'fromNode',entry,'awaiting-loop-pick','loop'),
        (history['redo'],'fromNode',entry,'awaiting-loop-pick','loop'),
        (loop['blank'],'fromNode',entry,'awaiting-loop-pick','loop'),
        (loop['typed'],'fromNode',entry,'awaiting-loop-pick','loop'),
        (loop['submitted'],'fromNode',item,'awaiting-loop-pick','loop'),
        (snippet['before'],'fromNode',item,'awaiting-snippet-fill','snippet'),
        (snippet['after'],'fromNode',rendered,'at-node','last'),
        (dirty['complete'],'fromNode',final['fromNode'],'complete',None),
        (dirty['dirty'],'fromNode',final['fromNode'],'complete',None),
        (dirty['cleared'],'fromNode',final['fromNode'],'complete',None),
        (dirty['closed'],'fromNode',final['fromNode'],None,None),
    )
    with zipfile.ZipFile(ROOT/'raw-readbacks.zip') as archive:
        assert archive.testzip() is None
        exact=set()
        for snapshot,key,text,phase,node in matrix:
            path=snapshot['raw']; assert path not in exact and path.endswith('/'+notes[key]); exact.add(path)
            actual=archive.read(path); state=snapshot['state']
            assert actual==text.encode() and snapshot['sha256']==sha(actual),path
            assert state['buffers'] and set(state['buffers'])=={text}
            assert (state['phase'],state['node'],state['writing'],state['blocked'])==(phase,node,False,False)
            assert not state['floating']
            if phase is None:
                assert not state['sidebar'] and not state['leaves']
            else:
                assert state['sidebar']==[notes[key]] and state['leaves']==[state['leaf']]
                assert state['target']==notes[key] and state['path'] in fixture['inputs']
        for key,note in notes.items():
            path='after-quit/'+note; exact.add(path)
            assert archive.read(path)==final[key].encode()
        for name,digest in fixture['inputs'].items():
            path='after-quit/'+name; exact.add(path)
            assert sha(archive.read(path))==digest
        assert len(archive.namelist())==len(exact)==24 and set(archive.namelist())==exact

    with zipfile.ZipFile(ROOT/'raw-ax.zip') as ax:
        assert ax.testzip() is None
        assert len(ax.namelist())==len(AX_NAMES) and set(ax.namelist())=={f'{k}.json' for k in AX_NAMES}
        for name,want in AX_NAMES.items():
            nodes=[n for n in json.loads(ax.read(name+'.json'))['nodes'] if not n.get('ignored')]
            mapped={(n.get('role',{}).get('value'),n.get('name',{}).get('value')):n for n in nodes}
            assert set(want)<=mapped.keys(),name
            if name=='explicit-dirty-checked':
                assert all(any(p['name']=='checked' and p['value']['value']=='true' for p in mapped[k]['properties']) for k in want)
            assert (ROOT/(name+'.png')).read_bytes().startswith(b'\x89PNG\r\n\x1a\n')

    gate=(ROOT/'check-release.log').read_text()
    assert '2029 passed | 2 skipped' in gate and 'Local prerequisites passed' in gate
    assert launch['assets']==identity['assets'] and all('SHA-256 '+v in gate for v in launch['assets'].values())
    assert '177 passed (177)' in (ROOT/'green.log').read_text()
    assert 'expected null not to be null' in (ROOT/'red.log').read_text()
    assert 'Publication BLOCKED: versions.json[3.7.2] must equal manifest minAppVersion 1.7.2' in (ROOT/'check-publication.log').read_text()
    failed=load('diagnostics/identity.json'); failed_exit=load('diagnostics/fresh-exit.json')
    assert failed['source']=='78fd41307b04c91c4ce837091996217b23789e5a'
    assert failed['assets']['main.js']!=launch['assets']['main.js']
    assert failed_exit['actionsCompleted'] is False and failed_exit['hostExit']==0 and failed_exit['cdpFree'] is True
    diagnostic=(ROOT/'diagnostics/native-run.log').read_text()
    assert 'Redo (X / Ctrl+→)' in diagnostic and 'Locator.click: Timeout' in diagnostic
    with zipfile.ZipFile(ROOT/'diagnostics/raw-readbacks.zip') as raw:
        assert raw.testzip() is None
        assert raw.read('history-back/Sidebar explicit node.md')==f"SYNTHETIC_BASE_fromNode_{failed['run']}\nSYNTHETIC_ENTRY_LINE_1\nSYNTHETIC_ENTRY_LINE_2".encode()
    with zipfile.ZipFile(ROOT/'diagnostics/harness-only-attempts.zip') as raw:
        assert raw.testzip() is None and len(raw.namelist())==len(set(raw.namelist()))==12
    print(f'PASS: {len(records)} final native observations, {len(matrix)} live note snapshots + 4 post-quit files, '
          f'{len(AX_NAMES)} raw AX trees, {len(files)+1} frozen files'+(f' checked against {commit}' if commit else ''))


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--git-commit')
    verify(p.parse_args().git_commit)
