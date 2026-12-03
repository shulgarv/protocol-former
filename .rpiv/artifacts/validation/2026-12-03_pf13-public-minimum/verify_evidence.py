"""Verify frozen synthetic evidence (read-only; does not launch Obsidian)."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import subprocess
import zipfile

ROOT = Path(__file__).resolve().parent
MANIFEST = 'evidence-manifest.json'
CASES = ('ordinary-launch', 'clean-completion', 'explicit-start', 'entry-and-history',
         'loop-empty-and-multiline', 'file-snippet-fill', 'dirty-completion',
         'floating-picker-escape-and-write', 'editor-existing-protocol', 'settings-folder-keyboard-apply')
LOOKUP = {
    'explicit-start': ('textbox', 'Enter standalone synthetic answer'),
    'history-back': ('button', 'Redo (X / Ctrl+→)'),
    'loop-blank': ('alert', ''),
    'snippet-before-submit': ('textbox', 'Synthetic value'),
    'explicit-dirty-checked': ('checkbox', 'Check synthetic ending'),
    'floating-completion': ('heading', 'Protocol complete'),
    'settings-draft': ('textbox', 'Snippet folder'),
}
ARCHIVE = 'fdf1f679485cb59524bf85d59854e7d1e064622b52702c7507112e7924fac477'
ASAR = '454462e6316bb9ea9726403e887a8be691eb34b2cff70a0a8d6db4d3de7615d9'
ASAR_GZ = 'c4794e2ee990b97ae61f533c6708ca6c7f92cda405273696c4328178357fe4c9'
SETTINGS = '.obsidian/plugins/radiprotocol/data.json'


def load(name):
    return json.loads((ROOT/name).read_bytes())


def sha(data):
    return hashlib.sha256(data).hexdigest()


def frozen_integrity(commit):
    manifest = load(MANIFEST)
    files = {p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*') if p.is_file()}-{MANIFEST}
    assert files == set(manifest), files ^ set(manifest)
    prefix = subprocess.check_output(['git', 'rev-parse', '--show-prefix'], cwd=ROOT, text=True).strip() if commit else ''
    for name in sorted(files|{MANIFEST}):
        data = (ROOT/name).read_bytes()
        if name != MANIFEST:
            assert manifest[name] == dict(size=len(data), sha256=sha(data)), name
        if commit:
            assert subprocess.check_output(['git', 'show', f'{commit}:{prefix}{name}'], cwd=ROOT) == data, name
    return len(files)


def verify(commit):
    count = frozen_integrity(commit)
    launch, host, fixture = (load(n) for n in ('launch.json', 'host.json', 'fixture.json'))
    final_run = 'pf13-floor-run.LyudGs'
    assert launch['source'] == '1b867c58a09b8326e273a19d77ec20e1641e4e8a'
    assert host['vault'] == launch['vault'] and launch['vault'].endswith('/'+final_run+'/sidebar/vault') and fixture['run'] == final_run
    assert launch['min'] == '1.7.4' and launch['arch'] == 'aarch64'
    assert (launch['archiveSha'], launch['asarSha']) == (ARCHIVE, ASAR)
    assert '--no-sandbox' not in launch['command'] and '--remote-debugging-address=127.0.0.1' in launch['command']
    assert host['title'].endswith('Obsidian v1.7.4') and host['plugins'] == ['radiprotocol']
    assert host['versions']['electron'] == '31.6.0' and host['versions']['chrome'] == '126.0.6478.234'
    assert host['registry'] == [] and host['offline'] is True
    assert load('exit.json') == dict(hostExit=0, cdpFree=True, ownedPidsGone=True, actionsCompleted=True)
    assert load('renderer.json') == dict(pageErrors=[], httpRequests=[])
    assert load('gates.json') == {'check:release': 0, 'check:publication': 1}
    publication = (ROOT/'check-publication.log').read_text()
    blockers = [s for s in publication.splitlines() if s.startswith('Publication BLOCKED:')]
    assert len(blockers) == 1 and all(v in blockers[0] for v in ('3.7.2', '1.7.4'))
    assert 'published 3.7.2 history remains 1.5.7' in publication
    assert not any(s.startswith('FAIL:') for s in publication.splitlines())

    release = load('release.json')
    feed = load('desktop-tag-feed.json')
    assert release['tag_name'] == 'v1.7.4' and not release['draft'] and not release['prerelease']
    asset, = [a for a in release['assets'] if a['name']=='obsidian-1.7.4-arm64.tar.gz']
    assert (asset['size'], asset['digest']) == (109412252, None)
    assert feed['latestVersion'] == '1.7.4' and base64.b64decode(feed['hash'], validate=True).hex() == ASAR_GZ
    installed = (ROOT/'installed-manifest.json').read_bytes()
    assert json.loads(installed)['minAppVersion'] == '1.7.4' and sha(installed) == launch['assets']['manifest.json']
    with zipfile.ZipFile(ROOT/'approach-diagnostics.zip') as archive:
        assert archive.testzip() is None
        prior = json.loads(archive.read('candidate/launch.json'))
        assert prior['min'] == '1.7.2' and json.loads(archive.read('candidate/exit.json'))['actionsCompleted']
        for name in ('main.js','styles.css'):
            assert prior['assets'][name] == launch['assets'][name]
    assert (ROOT/'native-run.log').read_bytes() == (ROOT/'results.jsonl').read_bytes()
    records = [json.loads(line) for line in (ROOT/'results.jsonl').read_text().splitlines()]
    assert tuple(r['case'] for r in records) == CASES == tuple(launch['cases'])
    assert all(r['verdict']=='PASS' for r in records)
    ordinary, clean, start, history, loop, snippet, dirty, floating, editor, settings = records
    assert start['selected'] == 'Resume at synthetic answer'
    assert history['back']['state']['canRedo'] and history['redo']['state']['loopDepth'] == 1
    assert loop['blank']['sha256'] == loop['typed']['sha256'] != loop['submitted']['sha256']
    assert snippet['preview'] == 'SNIPPET SYNTHETIC_FIELD_VALUE END'
    assert dirty['dirty']['state']['dirty'] and not dirty['cleared']['state']['dirty']
    assert not clean['closed']['state']['sidebar'] and not ordinary['start']['state']['floating']
    assert editor['documentId'] == 'pf13-sidebar-flow-'+final_run
    assert settings['draftOnlyUntilApply'] is True and settings['path'] == 'Snippets/MinHostScratch'

    with zipfile.ZipFile(ROOT/'raw-readbacks.zip') as z:
        post = load('post-quit.json')
        assert z.testzip() is None
        assert len(z.namelist()) == len(set(z.namelist())) == 28 and len(post) == 6
        for name, digest in post.items():
            assert sha(z.read('after-quit/'+name)) == digest, name
        for key, path in fixture['notes'].items():
            assert z.read('after-quit/'+path) == fixture['expected'][key].encode(), path
        assert z.read('after-quit/'+floating['note']) == floating['expected'].encode()
        assert post[floating['note']] == floating['sha256']
        assert z.read('after-quit/'+SETTINGS) == z.read('saved-settings.json')
        assert post[SETTINGS] == settings['sha256']
        persisted = json.loads(z.read('saved-settings.json'))
        assert (persisted['protocolFolderPath'], persisted['snippetFolderPath'], persisted['useSidebarRunner']) == ('Protocols', settings['path'], False)
        path = editor['path']; original = z.read('before-editor/'+path)
        assert sha(original) == fixture['inputs'][path]
        baseline, final = json.loads(original), json.loads(z.read('after-quit/'+path))
        difference = {k for k in baseline.keys()|final.keys() if baseline.get(k)!=final.get(k)}
        detail = load('editor-metadata.json')
        assert difference == set(detail['onlyChanged']) == {'updatedAt','viewport'}
        assert final['viewport'] == detail['viewport'] == {'x': 0, 'y': 0, 'zoom': 1}
        assert final['updatedAt'] == detail['updatedAt'] and final['id'] == editor['documentId']
        for name in fixture['inputs'].keys()-{path}:
            assert post[name] == fixture['inputs'][name], name

    with zipfile.ZipFile(ROOT/'raw-ax.zip') as ax:
        assert ax.testzip() is None
        assert len(ax.namelist()) == len(LOOKUP) and set(ax.namelist()) == {x+'.json' for x in LOOKUP}
        for name, expected in LOOKUP.items():
            actual = {(n.get('role',{}).get('value'),n.get('name',{}).get('value'))
                      for n in json.loads(ax.read(name+'.json'))['nodes'] if not n.get('ignored')}
            assert expected in actual, name
    print(f'Verified {count} frozen files, {len(records)} final native observations, {len(LOOKUP)} full AX captures and {len(post)} post-quit files.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--git-commit')
    verify(parser.parse_args().git_commit)
