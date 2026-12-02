"""Verify frozen PF-13 Library files offline; does not launch Obsidian."""
from hashlib import sha256
import json
from pathlib import Path
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parent
STEPS = {
    'reload-retains-locked-sending-no-auto-status-or-post': ('locked', 'sending', 0),
    'local-read-rejection-remains-locked': ('locked', 'sending', 0),
    'http-rejections-keep-sending-bytes-and-retry-lock': ('locked', 'sending', 3),
    'malformed-status-keeps-sending-and-uses-remote-error': ('locked', 'sending', 6),
    'generic-http-404-is-not-absence': ('locked', 'sending', 7),
    'unverifiable-only-updates-check-time-not-retry-lock': ('locked', 'sending', 8),
    'contradictory-degraded-absence-does-not-unlock': ('locked', 'sending', 10),
    'typed-http-404-enables-explicit-retry': ('typed-404', 'failed', 11),
    'backend-200-not-found-enables-explicit-retry': ('not-found-200', 'failed', 12),
    'definitive-no-pr-enables-retry-without-auto-post': ('no-pr', 'outcome_unknown', 13),
    'explicit-retry-only-in-memory-preserves-frozen-payload': ('no-pr', 'pending', 13),
    'rejected-url-remains-inert-on-read-and-get': ('unsafe-link', 'pending', 14),
    'explicit-get-repairs-link-opener-intercepted': ('unsafe-link', 'pending', 15),
    'closed-rejected-cannot-be-unlocked-by-stale-get': ('closed', 'rejected', 17),
    'merged-approved-until-published-never-retry': ('merged', 'published', 20),
}
SAFE = 'https://github.com/shulgarv/radiprotocol-library-backend/pull/424242'


def raw(path):
    return (ROOT/path).read_bytes()


def load(path):
    return json.loads(raw(path))


def sha(data):
    return sha256(data).hexdigest()


def payload_bytes(record):
    return json.dumps(record['payload'], ensure_ascii=False, indent=2).encode()


def descendants(nodes, node):
    for child in node.get('childIds', ()):
        item = nodes[child]
        yield item
        yield from descendants(nodes, item)


def verify_ax():
    cases = {
        'unknown': ('locked', {'Check status'}, {'Retry', 'Open PR'}),
        'retry-ready': ('no-pr', {'Check status', 'Retry'}, {'Open PR'}),
        'unsafe-link': ('unsafe-link', {'Check status'}, {'Open PR', 'Retry'}),
        'repaired-link': ('unsafe-link', {'Check status', 'Open PR'}, {'Retry'}),
        'published': ('merged', set(), {'Check status', 'Retry', 'Open PR'}),
    }
    with ZipFile(ROOT/'raw-ax.zip') as archive:
        assert archive.testzip() is None
        assert set(archive.namelist()) == {f'ax/{name}.json' for name in cases}
        for name, (case, expected, rejected) in cases.items():
            nodes = {n['nodeId']: n for n in json.loads(archive.read(f'ax/{name}.json'))['nodes']}
            row, = [n for n in nodes.values() if n['role']['value'] == 'listitem'
                    and f'pf13-{case}' in n.get('name', {}).get('value', '')]
            buttons = {n.get('name', {}).get('value', '') for n in descendants(nodes, row)
                       if not n['ignored'] and n['role']['value'] == 'button'}
            assert expected <= buttons and not (rejected & buttons), (name, buttons)


def main():
    manifest = load('evidence-manifest.json')
    actual = {p.relative_to(ROOT).as_posix() for p in ROOT.rglob('*') if p.is_file()}
    assert actual == set(manifest) | {'evidence-manifest.json'}, actual ^ set(manifest)
    for name, want in manifest.items():
        data = raw(name)
        assert want == {'bytes': len(data), 'sha256': sha(data)}, name
    ledger = raw('results.jsonl')
    assert ledger == raw('accepted.log')
    rows = list(map(json.loads, ledger.splitlines()))
    assert [r['scenario'] for r in rows] == list(STEPS)
    fixture = load('fixture.json')
    for r in rows:
        case, state, gets = STEPS[r['scenario']]
        assert (r['case'], r['state'], r['gets'], r['result'], r['requestId']) == (case, state, gets, 'PASS', fixture['ids'][case])
    assert rows[0]['recordSha256'] == rows[1]['recordSha256'] == rows[2]['recordSha256'] == rows[3]['recordSha256'] == rows[4]['recordSha256']
    assert rows[5]['recordSha256'] == rows[6]['recordSha256'] != rows[4]['recordSha256']
    last = {r['case']:r for r in rows}
    frozen, final = {}, {}
    for case, rid in fixture['ids'].items():
        initial = frozen[case] = load(f'initial/{case}.json')
        after = final[case] = load(f'final/{case}.json')
        assert initial['requestId'] == rid and initial['registryKey'] == fixture['base']+'/frozen'
        assert initial['state'] == ('pending' if case == 'unsafe-link' else 'sending')
        assert set(initial) == set(after)
        for k in set(initial) - {'state', 'updatedAt', 'receipt', 'lastError'}:
            assert initial[k] == after[k], (case, k)
        assert sha(payload_bytes(after)+b'\n') == after['digest']
        assert sha(raw(f'final/{case}.json')) == last[case]['recordSha256']
    assert {k:v for k,v in final['locked'].items() if k != 'updatedAt'} == {k:v for k,v in frozen['locked'].items() if k != 'updatedAt'}
    assert final['unsafe-link']['receipt'] == {**frozen['unsafe-link']['receipt'], 'prUrl': SAFE, 'prNumber': 424242}
    assert final['no-pr']['receipt']['prUrl'] == SAFE

    tx = load('transport.json')
    assert all(r['method'] == 'GET' and r['status'] != 418 for r in tx['http'])
    requests = [r for r in tx['http'] if r['path'] != '/current/catalog']
    assert len(requests) == rows[-1]['gets']
    assert [r['status'] for r in requests] == [502, 429, 409, 200, 200, 200, 404, 200, 200, 200, 404] + [200]*9
    assert requests[3]['body'] == 'null' and requests[6]['contentType'] == 'text/html'
    assert json.loads(requests[10]['body'])['error'] == 'not_found'
    assert tx['hook']['gets'] == [fixture['base']+r['path'] for r in requests]
    assert tx['hook']['posts'] == [{'url': fixture['base']+'/frozen/api/submit', 'allowed': True,
                                  'body': payload_bytes(frozen['no-pr']).decode()}]
    assert tx['hook']['opens'] == [{'url': SAFE, 'target': '_blank', 'features': 'noopener,noreferrer'}]

    before = list(map(json.loads, raw('baseline.log').splitlines()))
    assert [r['scenario'] for r in before] == ['baseline-null-misreported-as-local-read', 'baseline-typed-negative-hidden-by-native-throw']
    assert before[0]['state'] == before[1]['state'] == 'sending'
    assert 'local submission record' in before[0]['notice'] and '404' in before[1]['notice']
    assert load('baseline-fixture.json')['assets']['main.js'] != fixture['assets']['main.js']
    assert load('reloaded.json') == {'replaced': True, 'owners': 0, 'plugins': ['radiprotocol']}
    host = load('host.json')
    assert host['title'].endswith('Obsidian 1.15.1') and host['plugins'] == ['radiprotocol'] and host['owners'] == 0 and not host['probeAlive']
    assert host['versions']['electron'] == '43.8.9'
    assert load('exit.json') == {'hostExit': 0, 'cdpFree': True, 'ownedPidsGone': True}
    assert load('post-quit.json') == {'records': {case:row['recordSha256'] for case,row in last.items()},
                                      'assets': fixture['assets'], 'httpPosts': 0}
    assert b'9 failed | 22 passed (31)' in raw('unit-red.log')
    assert b'277 passed (277)' in raw('focused.log')
    assert b'2028 passed | 2 skipped (2030)' in raw('check-release.log')
    verify_ax()
    print(f'{len(manifest)} frozen files verified: {len(rows)} final PASS, {len(requests)} status GET, 0 HTTP POST, 5 AX trees, {len(last)} post-shutdown record readbacks.')


if __name__ == '__main__':
    main()
