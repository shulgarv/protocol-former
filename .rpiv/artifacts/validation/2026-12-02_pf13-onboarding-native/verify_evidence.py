#!/usr/bin/env python3
"""Read-only validation of the frozen PF13 onboarding proof; does not launch Obsidian."""
import hashlib
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
CASES = ('note-collision', 'note-picker-escape', 'note-picker-enter',
         'missing-folder-settings-retry', 'offline-explicit-first-output',
         'configured-direct-picker', 'protocol-collision')
CAPTURES = ('note-collision', 'child-picker', 'empty-folder-before-opt-in',
            'offline-demo-answer', 'offline-first-output',
            'configured-direct-picker', 'protocol-collision')


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read(name):
    return (ROOT / name).read_bytes()


def load(name):
    return json.loads(read(name))


def key(name):
    return [{'key':name,'trusted':True}]


def main():
    manifest = load('evidence-manifest.json')
    expected_paths = {p.relative_to(ROOT).as_posix() for p in ROOT.iterdir() if p.is_file()} - {'evidence-manifest.json'}
    assert set(manifest['files']) == expected_paths
    for name, info in manifest['files'].items():
        data = read(name)
        assert len(data) == info['bytes'] and digest(data) == info['sha256'], name
    identity, fixtures, host, launch = (load(n) for n in ('identity.json','fixture.json','fresh-host.json','fresh-launch.json'))
    assert identity['commit'] == manifest['testedCommit'] == '2be40a2d23fb8adb61638e084d8ec79a1f888b88'
    assert identity['run'] == manifest['run'] and tuple(identity['cases']) == CASES
    assert host['title'].endswith('Obsidian 1.15.1') and host['electron'] == '43.8.9'
    assert host['vault'] == launch['vault'] == identity['vault'] and host['plugins'] == ['radiprotocol']
    assert host['sidebar'] is False and host['platform'] == 'linux'
    assert '--remote-debugging-address=127.0.0.1' in launch['args'] and '--no-sandbox' not in launch['args']
    assert load('fresh-exit.json') == {'hostExit': 0, 'cdpFree': True, 'ownedPidsGone': True,
                                      'actionsCompleted': True, 'cleanup': 'renderer app.quit cleanup'}
    assert read('native-run.log') == read('results.jsonl')
    rows = [json.loads(line) for line in read('results.jsonl').splitlines()]
    assert tuple(row['case'] for row in rows) == CASES
    assert all(row['verdict']=='PASS' and not row['rendererHttp'] and not row['state']['library']
               and row['transport']['offline'] and not row['transport']['attempts'] for row in rows)
    assert [row['transport']['clients'] for row in rows] == [1,1,1,2,2,2,3]
    assert all(not row['state']['runners'] for row in rows)
    fixture_bodies = fixtures['initialContents']
    initial = {p:digest(t.encode()) for p,t in fixture_bodies.items()}
    target, decoy, demo_note, protocol, collision = (fixtures[name] for name in ('target','decoy','demoNote','protocol','collision'))
    assert set(initial) == {target,decoy,demo_note} and initial == load('initial-tree.json')
    assert all(row['tree'] == initial for row in rows[:4])
    assert rows[0]['preserved'] == demo_note and rows[0]['state']['active'] is None
    assert rows[1]['keys'] == key('Escape') and rows[1]['events'] == ['onClose'] and rows[1]['state']['wizard']
    assert rows[2]['keys'] == key('Enter') and rows[2]['events'] == ['onClose','onChooseSuggestion']
    assert rows[2]['state']['active'] == target and rows[2]['state']['folder'] == ''
    assert rows[3]['applied'] == rows[3]['state']['folder'] == protocol.rsplit('/',1)[0]
    assert rows[3]['state']['wizard'] and not rows[3]['state']['pick']
    doc = load('created-demo.json')
    assert doc['id'] == 'protocol-former-synthetic-demo-v1' and doc['version'] == 1
    assert [n['kind'] for n in doc['nodes']] == ['start','question','answer']
    assert rows[4]['selectedProtocol'] == protocol
    output = fixture_bodies[target] + fixtures['firstOutput']
    assert rows[4]['output'] == output and read('first-output.md') == output.encode()
    assert rows[4]['state']['buffers'] == [{'path':target,'text':output}]
    after_demo = {**initial, target:digest(read('first-output.md')), protocol:digest(read('created-demo.json'))}
    assert rows[4]['tree'] == rows[5]['tree'] == after_demo
    assert rows[5]['keys'] == key('Enter') and rows[5]['selected'] == [f'{protocol}#{decoy}']
    assert rows[5]['wizardSkipped'] and not rows[5]['state']['wizard'] and rows[5]['state']['active'] == decoy
    assert rows[6]['preserved'] == collision and rows[6]['state']['wizard']
    other = load('collision-original.json')
    assert other['id'] == rows[6]['unrelatedId'] != doc['id'] and other['schema'] == doc['schema']
    final = {**after_demo, collision:digest(read('collision-original.json'))}
    after_quit = load('post-quit.json')
    assert rows[6]['tree'] == load('final-tree.json') == after_quit['tree'] == final
    assert after_quit['installedAssets'] == identity['assets'] == launch['assets']
    settings = load('final-settings.json')
    assert settings['protocolFolderPath'] == collision.rsplit('/',1)[0] and settings['libraryRegistryUrl'] == 'https://127.0.0.1:1'
    assert digest(read('final-settings.json')) == after_quit['settingsSha256']
    t = load('transport.json')
    assert t['guardedClients'] == 3 and not (t['rendererHttp'] or t['registryAttempts'] or t['pageErrors'])
    with ZipFile(ROOT/'raw-ax.zip') as archive:
        assert archive.testzip() is None
        assert archive.namelist() == [s+'.json' for s in CAPTURES]
        visible = {}
        for stem in CAPTURES:
            assert read(stem+'.png').startswith(b'\x89PNG\r\n\x1a\n')
            tree = json.loads(archive.read(stem+'.json'))
            visible[stem] = {(n.get('role',{}).get('value'),n.get('name',{}).get('value'))
                             for n in tree['nodes'] if not n['ignored']}
        assert ('button','Choose Markdown note') in visible['note-collision']
        assert ('textbox','Choose Markdown note') in visible['child-picker']
        assert ('button','Try again') in visible['empty-folder-before-opt-in']
        assert ('button','1 Insert example') in visible['offline-demo-answer']
        assert ('alert','') in visible['protocol-collision']
    with ZipFile(ROOT/'diagnostics.zip') as archive:
        assert archive.testzip() is None
        assert len(archive.namelist()) == len(set(archive.namelist())) == 12
        assert sum(name.endswith('/driver.log') for name in archive.namelist()) == 3
    assert b'Tests  38 passed (38)' in read('focused.log')
    assert b'2029 passed | 2 skipped' in read('check-release.log')
    assert b'1.7.2' in read('check-publication.log') and b'1.5.7' in read('check-publication.log')
    print(f"Verified {len(expected_paths)} files, {len(rows)} native observations, "
          f"{len(CAPTURES)} full AX captures, {len(final)} post-quit content files and exact settings bytes.")


if __name__ == '__main__':
    main()
