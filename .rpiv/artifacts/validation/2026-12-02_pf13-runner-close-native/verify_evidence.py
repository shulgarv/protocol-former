"""Verify archived real PF13 Runner close evidence, without launching Obsidian."""
import argparse
import hashlib
import json
import subprocess
import zipfile
from pathlib import Path

ROOT=Path(__file__).resolve().parent
MANIFEST='evidence-manifest.json'
CASES={'floating': ('button','window'), 'sidebar': ('button','palette','tab-menu','window')}
AX={
    'floating-guard-dialog': ('Discard unsaved session text?','Cancel','Discard text'),
    'sidebar-guard-dialog': ('Discard unsaved session text?','Cancel','Discard text'),
    'floating-window-before-close': ('Close window',),
    'sidebar-window-before-close': ('Close window',),
    'sidebar-palette-close': ('Close current tab',),
    'sidebar-tab-menu-close': ('Close',),
}


def load(name):
    return json.loads((ROOT/name).read_text())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def empty(readback,expected):
    state=readback['state']
    assert state['roots']==0 and not state['floating'] and not state['sidebar'] and not state['leaves']
    assert len(state['menus'])==1 and state['buffers'] and all(s==expected for s in state['buffers'])
    assert readback['noteBytes']==expected and readback['sha256']==sha(expected.encode())
    if 'cleanup' in readback:
        assert readback['cleanup']==dict(confirmation=False,draft=False,guard=False,listener=False,mounted=False,shellSession=False,tabGuard=False)


def verify(commit):
    manifest=load(MANIFEST)
    files={str(p.relative_to(ROOT)) for p in ROOT.rglob('*') if p.is_file()}-{MANIFEST}
    assert set(manifest)==files, set(manifest)^files
    for name in sorted(files|{MANIFEST}):
        data=(ROOT/name).read_bytes()
        if name!=MANIFEST:
            assert manifest[name]==dict(size=len(data),sha256=sha(data)),name
        if commit:
            prefix=subprocess.check_output(['git','rev-parse','--show-prefix'],cwd=ROOT,text=True).strip()
            assert subprocess.check_output(['git','show',f'{commit}:{prefix}{name}'],cwd=ROOT)==data,name

    want=[m+'-'+a for m,actions in CASES.items() for a in actions]
    text=(ROOT/'results.jsonl').read_text()
    assert text==(ROOT/'native-run.log').read_text()
    ordered=[json.loads(line) for line in text.splitlines()]
    assert [r['case'] for r in ordered]==want
    assert all(r['verdict']=='PASS' for r in ordered)
    rows={r['case']:r for r in ordered}
    assert load('identity.json')['matrix']=={m:list(a) for m,a in CASES.items()}
    gate=(ROOT/'check-release.log').read_text()
    assert '2028 passed | 2 skipped' in gate and 'Local prerequisites passed' in gate
    assert '136 passed (136)' in (ROOT/'focused.log').read_text()
    assert 'Test timed out in 5000ms' in (ROOT/'diagnostics/check-release-first.log').read_text()
    assert load('diagnostics/first-selector-exit.json')['actionsCompleted'] is False
    total_docs=set()
    observed_paths=set()
    verified_native_pids=set()
    with zipfile.ZipFile(ROOT/'raw-readbacks.zip') as raw:
        assert raw.testzip() is None
        for m,actions in CASES.items():
            fixtures=load(f'{m}/fixture.json')
            assert set(fixtures)==set(actions)
            launch=[load(f'{m}/{phase}-launch.json') for phase in ('fresh','restart')]
            assert launch[0]['vault']==launch[1]['vault'] and launch[0]['vault'].endswith(f'/{m}/vault')
            for i,phase in enumerate(('fresh','restart')):
                live=load(f'{m}/{phase}-host.json')
                assert live['vault']==launch[i]['vault'] and live['title'].endswith('Obsidian 1.15.1')
                assert live['plugins']==['radiprotocol'] and live['sidebar']==(m=='sidebar') and live['electron']=='43.8.9'
                assert all('SHA-256 '+v in gate for v in launch[i]['assets'].values())
                verified_native_pids.add(launch[i]['pid'])
                exit_info=load(f'{m}/{phase}-exit.json')
                assert exit_info==dict(hostExit=0,cdpFree=True,ownedPidsGone=True,actionsCompleted=True,cleanup=None if phase=='fresh' else 'renderer app.quit cleanup')
            for a,f in fixtures.items():
                row=rows[m+'-'+a]
                before=row['before']
                assert before['guard']==dict(answer=1,blocked=False,confirm=False,draft=True,guard=True,writing=False)
                assert before['noteBytes']==f['expected'] and before['sha256']==sha(f['expected'].encode())
                assert all(before[k]==f[k] for k in ('answer','draft','pending'))
                assert before['state']['roots']==1
                total_docs.add(f['note'])
                if a=='button':
                    assert row['confirmationsObserved']==2 and row['cancel']==before
                    empty(row['closed'],f['expected'])
                elif a in ('palette','tab-menu'):
                    assert row['confirmationsObserved']==0 and row['control']==('Close current tab' if a=='palette' else 'Close')
                    empty(row['closed'],f['expected'])
                else:
                    assert row['control']['ariaLabel']=='Close window'
                    empty(row['startup'],f['expected']); empty(row['freshSessionClosed'],f['expected'])
                    assert row['startup']['state']['menus']==before['state']['menus']
            row=rows[m+'-window']
            for suffix,k in [('after-window-close','exit'),('after-restart-quit','afterRestartQuit')]:
                result=row[k]; prefix=f'{m}/{suffix}/'
                assert result['matchedDraftMarkers']==0
                states=[{}] if m=='sidebar' and k=='exit' else []
                assert result['sidebarWorkspaceStates']==states
                for f in fixtures.values():
                    for p in (f['note'],f['protocol']):
                        observed_paths.add(prefix+p)
                    data=raw.read(prefix+f['note'])
                    assert data==f['expected'].encode()
                    assert sha(raw.read(prefix+f['protocol']))==f['protocolSha']
                    assert result['notes'][f['note']]==dict(text=f['expected'],sha256=sha(data),protocolSha=f['protocolSha'])
                assert len(result['notes'])==len(fixtures)
                assert {'.obsidian/workspace.json','.obsidian/plugins/radiprotocol/data.json'}<=set(result['jsons'])
                for name,digest in result['jsons'].items():
                    data=raw.read(prefix+name)
                    observed_paths.add(prefix+name)
                    assert sha(data)==digest and all(f[field].encode() not in data for f in fixtures.values() for field in ('answer','draft','pending'))
                    parsed=json.loads(data)
                    if name=='.obsidian/workspace.json':
                        layout=json.dumps(parsed,separators=(',',':'))
                        assert layout.count('"type":"radiprotocol-sidebar-runner"')==len(states)
    assert len(raw.namelist())==len(observed_paths)==len(set(raw.namelist())) and set(raw.namelist())==observed_paths
    assert len(verified_native_pids)==4 and len(total_docs)==len(want)
    with zipfile.ZipFile(ROOT/'raw-ax.zip') as archive:
        assert archive.testzip() is None
        assert set(archive.namelist())=={n+'.json' for n in AX}
        for name,expected in AX.items():
            names={n.get('name',{}).get('value') for n in json.loads(archive.read(name+'.json'))['nodes'] if not n['ignored']}
            assert set(expected)<=names,(name,expected)
            mode,png=name.split('-',1)
            assert (ROOT/mode/(png+'.png')).read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
    print(f'{len(want)} unique native scenarios, {len(verified_native_pids)} clean host exits, {len(total_docs)} exact notes, '
          f'{len(observed_paths)} raw persisted readbacks, {len(AX)} raw AX captures, {len(manifest)} frozen files verified')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--git-commit')
    verify(parser.parse_args().git_commit)
