#!/usr/bin/env python3
"""Verify frozen PF-13 evidence without starting Obsidian or touching a vault."""
import argparse
import hashlib
import json
import subprocess
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[3]
BASE = '9c4c9b6b9f4079a88e987783ffe25867ecd09a89'
RUN = 'pf13-first-run.pKAQba'
NOTE = 'Protocol Former demo.md'
MARKER = b'<!-- protocol-former-synthetic-demo-v1 -->\n\n'
PROTOCOL = 'Protocols/Protocol Former demo.rp.json'
RESULT = 'Demo text inserted. This is not a medical report.'
CASES = ('empty-escape-no-writes', 'explicit-demo-note-only', 'explicit-demo-protocol-before-answer',
         'offline-first-result-keyboard', 'protocol-collision', 'note-collision')
CAPTURES = ('empty-before-opt-in', 'demo-note-before-protocol', 'demo-answer-before-write',
            'offline-first-result', 'protocol-collision', 'note-collision')
ERROR = 'Could not complete this action. Check the target note and configured folder, then try again. Existing files are not overwritten.'


def digest(data):
    return hashlib.sha256(data).hexdigest()


def read(name):
    return (ROOT/name).read_bytes()


def load(name):
    return json.loads(read(name))


def keys(name, answer):
    return [{'key': name, 'trusted': True, 'answer': answer}]


def check_manifest(commit):
    manifest_file = 'evidence-manifest.json'
    manifest = load(manifest_file)
    files = manifest['files']
    assert manifest['testedCommit'] == BASE and manifest['run'] == RUN
    present = {p.name for p in ROOT.iterdir() if p.is_file()}-{manifest_file}
    assert set(files) == present
    for name, metadata in files.items():
        data = read(name)
        assert metadata == {'bytes': len(data), 'sha256': digest(data)}, name
    if commit:
        rel = ROOT.relative_to(REPO).as_posix()
        for name in sorted(present | {manifest_file}):
            assert subprocess.check_output(['git', 'show', f'{commit}:{rel}/{name}'], cwd=REPO) == read(name), name
    return len(files)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--git-commit')
    args = parser.parse_args()
    size = check_manifest(args.git_commit)
    launch, host, fixtures, post = (load(n) for n in ('launch.json', 'host.json', 'fixtures.json', 'post-quit.json'))
    assert host['title'].endswith('Obsidian v1.7.4') and (host['electron'], host['chrome']) == ('31.6.0', '126.0.6478.234')
    assert host['vault'] == launch['vault'] and Path(host['vault']).parent.name == launch['run'] == RUN
    assert launch['source'] == BASE and launch['arch'] == 'aarch64'
    assert launch['archiveSha'] == 'fdf1f679485cb59524bf85d59854e7d1e064622b52702c7507112e7924fac477'
    assert launch['executableSha'] == 'ce5b0407c67a8301b0cc164aeff2c0509d4a52fbe448101864145cd7b6a697ae'
    assert launch['asarSha'] == '454462e6316bb9ea9726403e887a8be691eb34b2cff70a0a8d6db4d3de7615d9'
    assert launch['assets'] == post['installedAssets'] and set(launch['assets']) == {'main.js', 'styles.css', 'manifest.json'}
    assert '--remote-debugging-address=127.0.0.1' in launch['command'] and '--no-sandbox' not in launch['command']
    assert (host['plugins'], host['registry'], host['online'], host['theme'], host['locale'], host['sidebar']) == (['radiprotocol'], [], False, 'light', 'en', False)
    assert (host['protocolRoot'], host['snippetRoot']) == ('Protocols', 'Snippets')
    assert load('exit.json') == {'hostExit': 0, 'cdpFree': True, 'parentPidsGone': True,
                                'processGroupMembers': [], 'actionsCompleted': True}
    assert load('renderer.json') == {'pageErrors': [], 'httpRequests': []}
    assert read('results.jsonl') == read('native-run.log')
    rows = [json.loads(line) for line in read('results.jsonl').splitlines()]
    assert tuple(row['case'] for row in rows) == CASES
    states = [row['state'] for row in rows]
    assert all(r['verdict'] == 'PASS' for r in rows)
    assert all(s['offline'] and s['sameClient'] and not (s['attempts'] or s['registry'] or s['library'] or s['picker']) for s in states)
    assert [s['active'] for s in states] == [None, NOTE, NOTE, NOTE, NOTE, None]
    assert [s['wizard'] for s in states] == [False, True, False, False, True, True]
    assert [s['runners'] for s in states] == [[], [], [[PROTOCOL, NOTE]], [], [], []]
    assert rows[0]['keys'] == keys('Escape', False) and rows[0]['absentRoots'] == ['Protocols', 'Snippets']
    assert rows[1]['noProtocolRoot'] and rows[3]['keys'] == keys('Enter', True) and rows[3]['output'] == RESULT
    assert rows[4]['preserved'] == PROTOCOL and rows[5]['preserved'] == NOTE

    parked_note, parked_protocol = fixtures['parkedNote'], fixtures['parkedProtocol']
    assert len({NOTE, PROTOCOL, parked_note, parked_protocol}) == 4
    with ZipFile(ROOT/'bytes.zip') as archive:
        assert archive.testzip() is None
        b = archive.read
        original_protocol = b('before-answer/'+PROTOCOL)
        new_protocol = b('collision-before/'+PROTOCOL)
        new_note = b('collision-before/'+NOTE)
        written = MARKER+RESULT.encode()
        assert b('before-answer/'+NOTE) == MARKER and b('after-answer/'+NOTE) == written
        demo, other = json.loads(original_protocol), json.loads(new_protocol)
        assert demo['id'] == rows[2]['demoDocumentId'] == 'protocol-former-synthetic-demo-v1'
        assert demo['schema'] == other['schema'] == 'radiprotocol.protocol' and demo['version'] == other['version'] == 1
        assert [node['kind'] for node in demo['nodes']] == ['start', 'question', 'answer']
        assert other['id'] == fixtures['collisionProtocolId'] == rows[4]['unrelatedId'] != demo['id']
        assert new_note.startswith(b'Unrelated synthetic note ') and MARKER not in new_note
        assert not states[0]['buffers'] and not states[-1]['buffers']
        assert [s['buffers'] for s in states[1:5]] == [[{'path': NOTE, 'text': text.decode()}] for text in (MARKER, MARKER, written, written)]
        trees = [{}, {NOTE: MARKER}, {NOTE: MARKER, PROTOCOL: original_protocol},
                 {NOTE: written, PROTOCOL: original_protocol},
                 {NOTE: written, PROTOCOL: new_protocol, parked_protocol: original_protocol},
                 {NOTE: new_note, PROTOCOL: new_protocol, parked_protocol: original_protocol, parked_note: written}]
        for row, tree in zip(rows, trees, strict=True):
            assert row['tree'] == {p: digest(data) for p, data in tree.items()}
        assert post['tree'] == rows[-1]['tree']
        assert set(archive.namelist()) == {'before-answer/'+NOTE, 'before-answer/'+PROTOCOL,
                'after-answer/'+NOTE, 'collision-before/'+PROTOCOL, 'collision-before/'+NOTE,
                'after-quit/settings.json', *('after-quit/'+p for p in trees[-1])}
        assert len(archive.namelist()) == 10
        for path, data in trees[-1].items():
            assert b('after-quit/'+path) == data
        settings = b('after-quit/settings.json')
        assert json.loads(settings) == {'libraryRegistryUrl': 'http://127.0.0.1:1'}
        assert post['settingsSha256'] == digest(settings)

    with ZipFile(ROOT/'raw-ax.zip') as archive:
        assert archive.testzip() is None and archive.namelist() == [stem+'.json' for stem in CAPTURES]
        pairs = []
        for stem in CAPTURES:
            assert read(stem+'.png').startswith(b'\x89PNG\r\n\x1a\n')
            tree = json.loads(archive.read(stem+'.json'))
            pairs.append({(n.get('role', {}).get('value'), n.get('name', {}).get('value'))
                           for n in tree['nodes'] if not n['ignored']})
        assert {('button', 'Choose Markdown note'), ('button', 'Create/open demo note')} <= pairs[0]
        assert {('button', 'Try again'), ('button', 'Try demo protocol')} <= pairs[1]
        assert ('button', '1 Insert example') in pairs[2] and ('StaticText', RESULT) in pairs[3]
        assert all({('alert', ''), ('StaticText', ERROR)} <= s for s in pairs[4:])
    gates = load('gates.json')
    assert gates == {'native_driver': 0, 'check:release': 0, 'check:publication': 1, 'passed': 2030, 'optInSkipped': 2}
    assert b'2030 passed | 2 skipped' in read('check-release.log')
    assert b'Publication BLOCKED: versions.json[3.7.2] must equal manifest minAppVersion 1.7.4' in read('check-publication.log')
    for name, sha256 in post['installedAssets'].items():
        assert any(line.startswith(f'Asset {name}:') and line.endswith(sha256) for line in read('check-release.log').decode().splitlines())
    print(f'Verified {size} files, {len(rows)} native observations, {len(CAPTURES)} full AX captures, '
          f'{len(post["tree"])} post-quit content files and exact settings bytes.')


if __name__ == '__main__':
    main()
