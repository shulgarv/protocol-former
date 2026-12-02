"""Read-only validation of frozen PF13 evidence, not a second native run."""
import argparse
import hashlib
import json
import re
import struct
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
MANIFEST = 'evidence-manifest.json'
CASES = {
    'run-partial-cancel': ('ArrowDown','Escape'),
    'run-duplicate-second': ('ArrowDown','ArrowUp','ArrowDown','Enter'),
    'run-name-only-empty': ('Enter','Escape'),
    'editor-empty': ('Escape',),
    'editor-whitespace-enter': ('Enter',),
    'editor-exact-duplicate-enter': ('ArrowDown','Enter'),
    'editor-partial-default-enter': ('Enter',),
    'editor-no-results-cancel-and-create': ('Enter',),
    'editor-mixed-explicit-create': ('ArrowDown','ArrowDown','Enter'),
}
CAPTURES = {'run-partial-duplicates', 'editor-partial-matches-first', 'editor-create-only', 'editor-explicit-create-selected'}


def load(name):
    return json.loads((ROOT/name).read_text())


def text(name):
    return (ROOT/name).read_text()


def hash_bytes(b):
    return hashlib.sha256(b).hexdigest()


def verify(commit):
    manifest = load(MANIFEST)
    files = {str(p.relative_to(ROOT)) for p in ROOT.rglob('*') if p.is_file()}-{MANIFEST}
    assert set(manifest)==files, (set(manifest)^files)
    for name, metadata in manifest.items():
        data = (ROOT/name).read_bytes()
        assert metadata=={'size': len(data), 'sha256': hash_bytes(data)}, name
    if commit:
        prefix = subprocess.check_output(['git','rev-parse','--show-prefix'],cwd=ROOT,text=True).strip()
        for name in sorted(files|{MANIFEST}):
            blob = subprocess.check_output(['git','show',f'{commit}:{prefix}{name}'], cwd=ROOT)
            assert blob==(ROOT/name).read_bytes(), name

    launch, host = load('launch.json'), load('host.json')
    assert launch['vault']==host['vault'] and re.search(r'/pf13-picker\.[A-Za-z0-9]+/vault$',host['vault'])
    assert host['title'].endswith('Obsidian 1.15.1') and host['versions']['electron']=='43.8.9'
    assert host['plugins']==['radiprotocol']
    assert host['assets']==launch['assets']
    gate = text('check-release.log')
    assert all(f'SHA-256 {sha}' in gate for sha in host['assets'].values())
    assert '2028 passed | 2 skipped' in gate and 'Local prerequisites passed' in gate
    assert 'Tests  38 passed (38)' in text('focused.log')
    assert load('exit.json')=={'hostExit': 0, 'cdpFree': True, 'ownedPidsGone': True, 'matrixComplete': True}
    assert 'window.__pf13PickerKeys' in text('diagnostics/native-run.log') or "'key': 'Escape', 'trusted': True" in text('diagnostics/native-run.log')
    assert load('diagnostics/exit.json')['matrixComplete'] is False

    fixture = load('fixture.json')
    lines = text('results.jsonl')
    assert lines==text('native-run.log')
    _records = [json.loads(line) for line in lines.splitlines()]
    assert tuple(r['case'] for r in _records)==tuple(CASES)==tuple(fixture['cases'])
    assert all(r['verdict']=='PASS' for r in _records)
    records = {r['case']:r for r in _records}
    for case, keys in CASES.items():
        r = records[case]
        assert tuple(e['key'] for e in r['keys'])==keys and all(e['trusted'] is True for e in r['keys']),case
        assert all(row['visible'] and row['secondaryVisible'] for row in r['rows']),case
    assert records['editor-whitespace-enter']['keys'][0]['value']=='   '
    assert records['editor-empty']['keys'][0]['value']==''
    assert records['editor-exact-duplicate-enter']['keys'][0]['value'].strip().casefold()==fixture['title'].casefold()
    reversed_run = records['run-duplicate-second']
    assert len(reversed_run['rows'])==2 and {r['secondary'] for r in reversed_run['rows']}==set(fixture['duplicatePaths'])
    assert reversed_run['selectedPath']==reversed_run['rows'][1]['secondary']
    index = fixture['duplicatePaths'].index(reversed_run['selectedPath'])
    assert reversed_run['question']==f"Synthetic picker question {index} {fixture['run']}"
    assert records['run-name-only-empty']['rows']==[]
    for case, idx in [('editor-whitespace-enter',0),('editor-exact-duplicate-enter',1),('editor-partial-default-enter',0)]:
        r = records[case]
        path = r['rows'][idx]['secondary']
        assert r['opened']['path']==path and r['opened']['docId']==json.loads(fixture['bodies'][path])['id']
    for case in ('editor-empty','editor-whitespace-enter','editor-exact-duplicate-enter'):
        assert all(not row['label'].startswith('Create protocol:') for row in records[case]['rows'])
    cancelled = records['editor-no-results-cancel-and-create']['cancelledKeys']
    assert cancelled==[{'key':'Escape','trusted':True,'value':records['editor-no-results-cancel-and-create']['keys'][0]['value']}]

    expected = {p:hash_bytes(b.encode()) for p,b in fixture['bodies'].items()}
    assert len(expected)==4 and expected==load('initial-tree.json')
    for r in _records:
        created = r.get('created')
        if created:
            path, title = created['path'], created['title']
            assert path==f'Protocols/{title}.rp.json' and path not in expected
            assert r['rows'][-1]['label']==f'Create protocol: {title}'
            data = (ROOT/(title.replace(' ','-')+'.created.json')).read_bytes()
            d = json.loads(data)
            assert hash_bytes(data)==created['sha256'] and (d['title'],d['id'])==(title,created['id'])
            assert d['schema']=='radiprotocol.protocol' and d['version']==1
            assert [n['kind'] for n in d['nodes']]==['start'] and d['edges']==[]
            expected[path]=created['sha256']
        assert r['tree']==expected,r['case']
    assert len(expected)==6 and expected==load('final-tree.json')==load('post-quit-tree.json')
    state = load('final-state.json')
    assert state['runnerKeys']==[] and len(state['editors'])==1
    assert state['editors'][0]['path']==_records[-1]['created']['path']

    with zipfile.ZipFile(ROOT/'raw-ax.zip') as archive:
        assert archive.testzip() is None
        assert set(archive.namelist())=={s+'.json' for s in CAPTURES}
        for cap in CAPTURES:
            png = (ROOT/(cap+'.png')).read_bytes()
            assert png.startswith(b'\x89PNG\r\n\x1a\n') and min(struct.unpack('>II',png[16:24]))>0
            ax = json.loads(archive.read(cap+'.json'))['nodes']
            visible_names = {n.get('name',{}).get('value') for n in ax if not n['ignored'] and n['role']['value']=='StaticText'}
            if cap!='editor-create-only':
                assert set(fixture['duplicatePaths'])<=visible_names,cap
            if cap.startswith('editor'):
                case = 'editor-no-results-cancel-and-create' if cap=='editor-create-only' else 'editor-mixed-explicit-create'
                assert records[case]['rows'][-1]['label'] in visible_names,cap
    key_count = sum(len(r['keys'])+len(r.get('cancelledKeys',[])) for r in _records)
    print(f'{len(_records)} unique PASS, {key_count} trusted key events, 2 created file readbacks, '
          f'4 originals unchanged, {len(CAPTURES)} full AX captures, {len(manifest)} frozen files verified'
          + (f' against Git {commit}' if commit else ''))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--git-commit', help='also compare archived bytes to this local commit')
    verify(p.parse_args().git_commit)
