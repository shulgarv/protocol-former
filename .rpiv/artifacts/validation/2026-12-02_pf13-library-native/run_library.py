"""Exercise Protocol Former's native Library against a synthetic loopback server.

Use the verified cached Obsidian 1.15.1 binaries and Playwright venv. The
script only accepts a fresh pf13-library-* scratch directory as run root.
Fixture hooks assert the exact HTTPS inputs then forward only to loopback
HTTP via stock Obsidian requestUrl. POST never enters requestUrl.
"""
import argparse
import hashlib
import json
import os
import re
import socket
import subprocess
import threading
import time
import uuid
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

REPO = Path('/home/hermes/projects/protocol-former')
CACHE = Path(os.environ['TMPDIR']).resolve() / 'pf13-native-20261201'
EXE = CACHE / 'host-current/obsidian-1.15.1-arm64/obsidian'
ARCHIVE_SHA = 'acc219e57e2630c4936e7655126572b62167ea02c2e66f8c25c948ad072b4e70'
CDP = 9233
ASSETS = ('main.js', 'styles.css', 'manifest.json')
STAMP = '2026-01-01T00:00:00.000Z'
UNSAFE = 'https://example.invalid/synthetic/pull/42'
SAFE = 'https://github.com/shulgarv/radiprotocol-library-backend/pull/424242'
FAULT = 'PF13 synthetic local read detail (must stay hidden)'
UNKNOWN = 'Outcome unknown — check status'
CHECK, RETRY, OPEN = 'Check status', 'Retry', 'Open PR'
UNAVAILABLE = 'PR link unavailable: the URL is missing or not allowed. The recorded submission status is unchanged.'
CASES = ('locked', 'typed-404', 'not-found-200', 'no-pr', 'unsafe-link', 'closed', 'merged')


def text(obj):
    return json.dumps(obj, ensure_ascii=False, indent=2) + '\n'


def dump(path, obj):
    with path.open('x') as out:
        out.write(text(obj))


def snapshot(path, data):
    with path.open('xb') as out:
        out.write(data)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def cli(*args):
    return subprocess.check_output(args, cwd=REPO, text=True).strip()


class Registry:
    def __init__(self):
        self.response = None
        self.events = []
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def answer(self, code, body, content_type='application/json'):
                outer.events.append({'method': self.command, 'path': self.path, 'status': code,
                                     'body': body, 'contentType': content_type})
                self.send_response(code)
                self.send_header('Content-Type', content_type)
                data = body.encode()
                self.send_header('Content-Length', str(len(data)))
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self):
                if self.path == '/current/catalog':
                    self.answer(200, text({'entries': [], 'serverTime': STAMP}))
                elif outer.response is not None and self.path == outer.response[0]:
                    self.answer(*outer.response[1:])
                else:
                    self.answer(418, 'Unexpected synthetic path', 'text/plain')

            def do_POST(self):
                self.answer(405, 'All HTTP POST is forbidden in this fixture', 'text/plain')

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        self.base = f'http://127.0.0.1:{self.server.server_port}'
        self.fake_base = f'https://127.0.0.1:{self.server.server_port}'
        self.thread = threading.Thread(target=self.server.serve_forever, daemon=True)

    def __enter__(self):
        self.thread.start()
        return self

    def __exit__(self, *_):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()


def prepare(root, base):
    vault = root/'vault'
    plug = vault/'.obsidian/plugins/radiprotocol'
    records = vault/'.radiprotocol/library/submissions'
    config = root/'config/obsidian'
    for directory in (root/'home', root/'cache', config, plug, records, root/'initial', root/'final', root/'ax'):
        directory.mkdir(parents=True, exist_ok=False)
    assets = {}
    for name in ASSETS:
        data = (REPO/name).read_bytes()
        snapshot(plug/name, data)
        assert (plug/name).read_bytes() == data
        assets[name] = sha(data)
    dump(config/'obsidian.json', {'vaults': {'pf13-library': {'path': str(vault), 'ts': int(time.time()*1000), 'open': True}}, 'updateDisabled': True})
    dump(vault/'.obsidian/app.json', {'settingsPopoutWindow': False})
    dump(vault/'.obsidian/core-plugins.json', [])
    dump(vault/'.obsidian/community-plugins.json', [])
    dump(plug/'data.json', {'protocolFolderPath': 'Protocols', 'snippetFolderPath': 'Snippets', 'locale': 'en',
                           'libraryRegistryUrl': base+'/current', 'textExpansionEnabled': False, 'textExpansionPhrases': []})
    (vault/'Synthetic.md').write_text('Synthetic PF13 Library fixture only.\n')
    ids = {case: str(uuid.uuid4()) for case in CASES}
    for case, rid in ids.items():
        payload = {'requestId': rid, 'release': {'fixture': case}, 'meta': {
            'title': 'Synthetic PF13 '+case, 'description': 'No clinical content', 'categories': ['other'],
            'authorDisplayName': 'Synthetic', 'requestId': rid, 'publicSharingConfirmed': True, 'rightsConfirmed': True}}
        old_receipt = {'prUrl': UNSAFE, 'prNumber': 42, 'branch': 'submit/'+rid, 'reused': False,
                       'degraded': False, 'receivedAt': STAMP} if case == 'unsafe-link' else None
        record = {'schema': 'radiprotocol.submission-record', 'version': 1, 'requestId': rid, 'createdAt': STAMP,
                  'updatedAt': STAMP, 'state': 'pending' if old_receipt else 'sending', 'digest': sha(text(payload).encode()),
                  'registryKey': base+'/frozen', 'sourceDocumentId': 'synthetic-'+case,
                  'sourceProtocolPath': 'Protocols/synthetic.rp.json', 'packageId': 'pf13-'+case,
                  'releaseVersion': '0.0.1', 'payload': payload, 'receipt': old_receipt, 'lastError': None}
        dump(records/f'{rid}.json', record)
        snapshot(root/'initial'/f'{case}.json', (records/f'{rid}.json').read_bytes())
    return vault, records, ids, assets


@contextmanager
def start_host(root):
    with socket.socket() as test:
        test.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        test.bind(('127.0.0.1', CDP))
    rfd, wfd = os.pipe()
    with (root/'xvfb.log').open('x') as xlog, (root/'obsidian.log').open('x') as log:
        x = subprocess.Popen(['Xvfb', '-displayfd', str(wfd), '-screen', '0', '1280x900x24', '-nolisten', 'tcp'],
                             pass_fds=(wfd,), stdout=xlog, stderr=subprocess.STDOUT)
        os.close(wfd)
        proc = None
        try:
            display = os.read(rfd, 100).decode().strip()
            os.close(rfd)
            assert display.isdigit(), display
            env = {**os.environ, 'HOME': str(root/'home'), 'XDG_CONFIG_HOME': str(root/'config'),
                   'XDG_CACHE_HOME': str(root/'cache'), 'DISPLAY': ':'+display, 'NO_PROXY': '127.0.0.1,localhost'}
            args = [str(EXE), '--user-data-dir='+str(root/'config/obsidian'), '--remote-debugging-address=127.0.0.1',
                    f'--remote-debugging-port={CDP}', '--disable-gpu', '--no-first-run', '--no-proxy-server',
                    '--host-resolver-rules=EXCLUDE 127.0.0.1, EXCLUDE localhost, MAP * ~NOTFOUND']
            proc = subprocess.Popen(args, env=env, stdout=log, stderr=subprocess.STDOUT)
            dump(root/'launch.json', {'vault': str(root/'vault'), 'pid': proc.pid, 'xvfbPid': x.pid,
                                      'display': display, 'archiveSha256': ARCHIVE_SHA, 'args': args})
            yield proc
        finally:
            if proc is not None and proc.poll() is None:
                proc.terminate()
                proc.wait(timeout=20)
            x.terminate()
            x.wait(timeout=20)
            with socket.socket() as probe:
                assert probe.connect_ex(('127.0.0.1', CDP)) != 0, 'CDP still listening after quit'
            assert not Path(f'/proc/{x.pid}').exists() and (proc is None or not Path(f'/proc/{proc.pid}').exists())
            dump(root/'exit.json', {'hostExit': proc.returncode if proc else None, 'cdpFree': True, 'ownedPidsGone': True})


class Matrix:
    def __init__(self, root, vault, records, ids, registry, context, page):
        self.root, self.vault, self.records, self.ids = root, vault, records, ids
        self.registry, self.page = registry, page
        self.cdp = context.new_cdp_session(page)
        self.document = f'{registry.fake_base}/frozen'
        self.section = page.get_by_role('list', name='My submissions', exact=True)
        self.jsonl = root/'results.jsonl'
        self.jsonl.touch(exist_ok=False)
        self.notice = page.locator('.notice')

    def boot(self):
        p = self.page
        p.get_by_role('button', name='Trust author and enable plugins', exact=True).click()
        p.evaluate('() => {app.setting.open(); app.setting.openTabById("community-plugins");}')
        p.locator('.setting-item[data-plugin-id="radiprotocol"] label.checkbox-container').click()
        p.wait_for_function('!!app.plugins.plugins.radiprotocol?.settingTab')
        p.evaluate('() => app.setting.close()')
        # Seed files predate the cold window/plugin boot; then replace that
        # runtime with a real plugin disable/enable cycle before view open.
        info = p.evaluate('''async () => {
          const old = app.plugins.plugins.radiprotocol.librarySubmissionService;
          await app.plugins.disablePlugin('radiprotocol');
          await app.plugins.enablePlugin('radiprotocol');
          const current = app.plugins.plugins.radiprotocol.librarySubmissionService;
          return { replaced: old !== current, owners: current.operations.size, plugins: Object.keys(app.plugins.plugins) };
        }''')
        assert info == {'replaced': True, 'owners': 0, 'plugins': ['radiprotocol']}, info
        assert self.registry.events == [], self.registry.events
        dump(self.root/'reloaded.json', info)
        p.evaluate('''({base, loopback, ids, retryId, safe}) => {
          const plugin = app.plugins.plugins.radiprotocol;
          const s = plugin.librarySubmissionService;
          const c = s.client;
          const registry = plugin.registryClient;
          const savedStatus = c.statusTransport, savedPost = c.transport, savedOpen = window.open;
          const savedCatalog = registry.requestUrl;
          const state = { allowed: false, gets: [], posts: [], opens: [], restore() {
            c.statusTransport = savedStatus; c.transport = savedPost; window.open = savedOpen;
            registry.requestUrl = savedCatalog;
            delete window.__pf13Library;
          }};
          const endpoint = base + '/frozen';
          registry.requestUrl = request => {
            if (request.url !== base + '/current/catalog' || request.method !== 'GET') throw Error('non-fixture catalog blocked');
            return savedCatalog({...request, url: loopback + '/current/catalog'});
          };
          c.statusTransport = url => {
            state.gets.push(url);
            if (!ids.some(id => url === endpoint + '/api/submissions/' + id)) throw Error('non-fixture status blocked');
            return savedStatus(loopback + url.slice(base.length));
          };
          c.transport = async (url, body) => {
            state.posts.push({url, body, allowed: state.allowed});
            if (!state.allowed || url !== endpoint + '/api/submit' || JSON.parse(body).requestId !== retryId)
              throw Error('unexpected POST blocked before HTTP');
            return {status: 200, bodyText: JSON.stringify({ok:true, requestId:retryId, prUrl:safe, prNumber:424242,
              branch:'submit/'+retryId, reused:true, degraded:false})};
          };
          window.open = (url, target, features) => {state.opens.push({url, target, features}); return null;};
          window.__pf13Library = state;
          app.commands.executeCommandById('radiprotocol:open-community-library');
        }''', {'base': self.registry.fake_base, 'loopback': self.registry.base, 'ids': list(self.ids.values()),
               'retryId': self.ids['no-pr'], 'safe': SAFE})
        self.section.wait_for(state='visible')
        expect(self.section.get_by_role('listitem')).to_have_count(len(CASES))

    def row(self, case):
        return self.section.get_by_role('listitem').filter(has_text='Synthetic PF13 '+case)

    def present(self, case, label, buttons):
        r = self.row(case)
        expect(r.locator('.radi-library-submission-state')).to_have_text(label)
        for name in (CHECK, RETRY, OPEN):
            locator = r.get_by_role('button', name=name, exact=True)
            if name in buttons:
                expect(locator).to_be_visible()
                expect(locator).to_be_enabled()
                bounds = locator.bounding_box()
                assert bounds and bounds['height'] > 0 and bounds['width'] > 0, (case, name, bounds)
            else:
                expect(locator).to_have_count(0)
        return r

    def record(self, case):
        return (self.records/f'{self.ids[case]}.json').read_bytes()

    def initial(self, case):
        return (self.root/'initial'/f'{case}.json').read_bytes()

    def get(self, case, code=200, body=None, raw=None, content_type='application/json'):
        rid = self.ids[case]
        path = f'/frozen/api/submissions/{rid}'
        data = raw if raw is not None else text({'requestId': rid, **(body or {})})
        self.registry.response = (path, code, data, content_type)
        before = len(self.status_traffic())
        button = self.row(case).get_by_role('button', name=CHECK, exact=True)
        old = button.element_handle()
        button.click()
        # Every check awaits refresh, rebuilding the row. This distinguishes
        # completed no-op reconciliation from an assertion racing the await.
        self.page.wait_for_function('(node) => !node.isConnected', arg=old)
        events = self.status_traffic()
        assert len(events) == before + 1 and events[-1] == {
            'method': 'GET', 'path': path, 'status': code, 'body': data, 'contentType': content_type}, (events[before:], self.notice.all_inner_texts())
        return events[-1]

    def status_traffic(self):
        return [e for e in self.registry.events if e['path'].startswith('/frozen/api/submissions/')]

    def hook(self):
        return self.page.evaluate('''() => { const {gets, posts, opens} = window.__pf13Library; return {gets, posts, opens}; }''')

    def capture(self, name, case):
        self.row(case).scroll_into_view_if_needed()
        snap = self.cdp.send('Accessibility.getFullAXTree')
        dump(self.root/'ax'/f'{name}.json', snap)
        self.row(case).screenshot(path=self.root/f'{name}.png')
        return f'ax/{name}.json'

    def result(self, scenario, case, **facts):
        data = json.loads(self.record(case))
        frozen = json.loads(self.initial(case))
        for key in frozen.keys() - {'state', 'updatedAt', 'receipt', 'lastError'}:
            assert data[key] == frozen[key], (case, key, data[key], frozen[key])
        assert sha(text(data['payload']).encode()) == data['digest']
        row = {'scenario': scenario, 'case': case, 'result': 'PASS', 'requestId': data['requestId'], 'state': data['state'],
               'recordSha256': sha(self.record(case)), 'gets': len(self.status_traffic()), **facts}
        with self.jsonl.open('a') as out:
            out.write(json.dumps(row, ensure_ascii=False) + '\n')
        print(json.dumps(row, ensure_ascii=False), flush=True)

    def final(self):
        c = self.page
        for case in CASES:
            snapshot(self.root/'final'/f'{case}.json', self.record(case))
        hook = self.hook()
        assert all(e['method'] == 'GET' and e['status'] != 418 for e in self.registry.events), self.registry.events
        dump(self.root/'transport.json', {'http': self.registry.events, 'hook': hook})
        c.evaluate('window.__pf13Library.restore()')
        state = c.evaluate('''() => { const p = app.plugins.plugins.radiprotocol;
          return {title:document.title, versions:process.versions, vault:app.vault.adapter.basePath,
                  plugins:Object.keys(app.plugins.plugins), owners:p.librarySubmissionService.operations.size,
                  probeAlive:!!window.__pf13Library}; }''')
        assert state['owners'] == 0 and state['probeAlive'] is False, state
        dump(self.root/'host.json', state)
        assert hook['gets'] == [self.registry.fake_base+e['path'] for e in self.status_traffic()], hook

    def baseline(self):
        self.present('locked', UNKNOWN, {CHECK})
        self.get('locked', raw='null')
        unread = self.notice.filter(has_text='Could not read the local submission record')
        expect(unread).to_be_visible()
        assert self.record('locked') == self.initial('locked')
        self.result('baseline-null-misreported-as-local-read', 'locked', notice=unread.inner_text())
        self.get('typed-404', 404, {'ok': False, 'error': 'not_found'})
        self.present('typed-404', UNKNOWN, {CHECK})
        assert self.record('typed-404') == self.initial('typed-404')
        rejection = self.notice.filter(has_text=re.compile(r'HTTP 404|status 404', re.I))
        expect(rejection).to_be_visible()
        self.result('baseline-typed-negative-hidden-by-native-throw', 'typed-404', notice=rejection.inner_text())
        assert self.hook()['posts'] == []

    def accepted(self):
        p = self.page
        self.present('locked', UNKNOWN, {CHECK})
        assert not self.status_traffic() and self.hook() == {'gets': [], 'posts': [], 'opens': []}
        assert self.record('locked') == self.initial('locked')
        # Direct service attempt tests the lock below the absent button.
        denied = p.evaluate('rid => app.plugins.plugins.radiprotocol.librarySubmissionService.retry(rid)', self.ids['locked'])
        assert denied == {'status': 'invalid-input', 'reason': 'interrupted attempt — check status before retrying'}, denied
        self.result('reload-retains-locked-sending-no-auto-status-or-post', 'locked', ax=self.capture('unknown', 'locked'))

        rid = self.ids['locked']
        p.evaluate('''({rid, detail}) => {
          const s = app.plugins.plugins.radiprotocol.librarySubmissionService.records, read = s.read;
          s.read = function(id) {
            if (id !== rid) return read.call(this, id);
            s.read = read;
            throw Error(detail);
          };
        }''', {'rid': rid, 'detail': FAULT})
        button = self.row('locked').get_by_role('button', name=CHECK, exact=True)
        old = button.element_handle()
        button.click()
        p.wait_for_function('(n) => !n.isConnected', arg=old)
        local_notice = self.notice.filter(has_text='Could not read the local submission record')
        expect(local_notice).to_be_visible()
        assert not any(FAULT in x for x in self.notice.all_inner_texts())
        local_notice.click()
        expect(local_notice).to_have_count(0)
        assert not self.status_traffic() and self.record('locked') == self.initial('locked')
        self.present('locked', UNKNOWN, {CHECK})
        self.result('local-read-rejection-remains-locked', 'locked')

        for code, error, expected in ((502, 'synthetic upstream failure', 'status check failed: HTTP 502'),
                                      (429, 'synthetic rate limit', 'submission rate limit reached'),
                                      (409, 'REQUEST_ID_DIGEST_MISMATCH', 'this request id was already used with different content')):
            self.get('locked', code, {'ok': False, 'error': error})
            self.present('locked', UNKNOWN, {CHECK})
            expect(self.notice.filter(has_text=expected)).to_be_visible()
            assert self.record('locked') == self.initial('locked')
        assert self.hook()['posts'] == []
        self.result('http-rejections-keep-sending-bytes-and-retry-lock', 'locked')

        for value in ('null', '{"ok":true,"status":"unknown-fixture"}', '<html>fixture</html>'):
            self.get('locked', raw=value)
            self.present('locked', UNKNOWN, {CHECK})
            assert self.record('locked') == self.initial('locked')
        expect(local_notice).to_have_count(0)
        expect(self.notice.filter(has_text='unexpected status response: HTTP 200').first).to_be_visible()
        self.result('malformed-status-keeps-sending-and-uses-remote-error', 'locked')

        self.get('locked', 404, raw='<html>route missing</html>', content_type='text/html')
        self.present('locked', UNKNOWN, {CHECK})
        expect(self.notice.filter(has_text='unexpected status response: HTTP 404')).to_be_visible()
        assert self.record('locked') == self.initial('locked')
        self.result('generic-http-404-is-not-absence', 'locked')

        self.get('locked', body={'ok': True, 'status': 'unverifiable', 'degraded': True})
        self.present('locked', UNKNOWN, {CHECK})
        after = json.loads(self.record('locked'))
        old = json.loads(self.initial('locked'))
        assert after.pop('updatedAt') != old.pop('updatedAt') and after == old, after
        assert self.hook()['posts'] == []
        self.result('unverifiable-only-updates-check-time-not-retry-lock', 'locked')

        after_degraded = self.record('locked')
        for ambiguous in ('no_pr', 'not_found'):
            self.get('locked', body={'ok': True, 'status': ambiguous, 'degraded': True})
            self.present('locked', UNKNOWN, {CHECK})
            assert self.record('locked') == after_degraded
        expect(self.notice.filter(has_text='status response cannot confirm absence').first).to_be_visible()
        self.result('contradictory-degraded-absence-does-not-unlock', 'locked')

        self.get('typed-404', 404, {'ok': False, 'error': 'not_found'})
        self.present('typed-404', 'Failed', {CHECK, RETRY})
        self.result('typed-http-404-enables-explicit-retry', 'typed-404')

        self.get('not-found-200', body={'ok': True, 'status': 'not_found'})
        self.present('not-found-200', 'Failed', {CHECK, RETRY})
        self.result('backend-200-not-found-enables-explicit-retry', 'not-found-200')

        self.get('no-pr', body={'ok': True, 'status': 'no_pr', 'digestMatch': True})
        r = self.present('no-pr', UNKNOWN, {CHECK, RETRY})
        assert self.hook()['posts'] == []
        self.result('definitive-no-pr-enables-retry-without-auto-post', 'no-pr', ax=self.capture('retry-ready', 'no-pr'))
        frozen = json.loads(self.initial('no-pr'))
        p.evaluate('window.__pf13Library.allowed = true')
        try:
            r.get_by_role('button', name=RETRY, exact=True).click()
            self.present('no-pr', 'Under review', {CHECK, OPEN})
        finally:
            p.evaluate('window.__pf13Library.allowed = false')
        posts = self.hook()['posts']
        assert posts == [{'url': self.document+'/api/submit', 'body': text(frozen['payload']).removesuffix('\n'), 'allowed': True}], posts
        self.result('explicit-retry-only-in-memory-preserves-frozen-payload', 'no-pr')

        r = self.present('unsafe-link', 'Under review', {CHECK})
        expect(r.get_by_text(UNAVAILABLE, exact=True)).to_be_visible()
        expect(r.get_by_role('link')).to_have_count(0)
        assert self.record('unsafe-link') == self.initial('unsafe-link')
        self.get('unsafe-link', body={'ok': True, 'status': 'pending', 'prUrl': UNSAFE, 'prNumber': 42})
        self.present('unsafe-link', 'Under review', {CHECK})
        expect(r.get_by_text(UNAVAILABLE, exact=True)).to_be_visible()
        expect(r.get_by_role('link')).to_have_count(0)
        assert self.hook()['opens'] == []
        self.result('rejected-url-remains-inert-on-read-and-get', 'unsafe-link', ax=self.capture('unsafe-link', 'unsafe-link'))
        self.get('unsafe-link', body={'ok': True, 'status': 'pending', 'prUrl': SAFE, 'prNumber': 424242})
        self.present('unsafe-link', 'Under review', {CHECK, OPEN})
        expect(r.get_by_text(UNAVAILABLE, exact=True)).to_have_count(0)
        receipt = json.loads(self.record('unsafe-link'))['receipt']
        assert receipt == {**json.loads(self.initial('unsafe-link'))['receipt'], 'prUrl': SAFE, 'prNumber': 424242}
        r.get_by_role('button', name=OPEN, exact=True).click()
        assert self.hook()['opens'] == [{'url': SAFE, 'target': '_blank', 'features': 'noopener,noreferrer'}]
        self.result('explicit-get-repairs-link-opener-intercepted', 'unsafe-link', ax=self.capture('repaired-link', 'unsafe-link'))

        self.get('closed', body={'ok': True, 'status': 'closed', 'prState': 'closed', 'merged': False})
        self.present('closed', 'Rejected', {CHECK})
        saved = self.record('closed')
        self.get('closed', body={'ok': True, 'status': 'no_pr'})
        self.present('closed', 'Rejected', {CHECK})
        assert self.record('closed') == saved
        self.result('closed-rejected-cannot-be-unlocked-by-stale-get', 'closed')

        self.get('merged', body={'ok': True, 'status': 'merged', 'merged': True, 'published': False})
        self.present('merged', 'Approved — pending publication', {CHECK})
        saved = self.record('merged')
        self.get('merged', body={'ok': True, 'status': 'not_found'})
        self.present('merged', 'Approved — pending publication', {CHECK})
        assert self.record('merged') == saved
        self.get('merged', body={'ok': True, 'status': 'merged', 'merged': True, 'published': True})
        self.present('merged', 'Published', set())
        assert len(self.hook()['posts']) == 1
        self.result('merged-approved-until-published-never-retry', 'merged', ax=self.capture('published', 'merged'))


def main():
    arg = argparse.ArgumentParser()
    arg.add_argument('root', type=Path)
    arg.add_argument('mode', choices=['baseline', 'accepted'])
    opts = arg.parse_args()
    root = opts.root.resolve()
    assert root.parent == CACHE.parent and root.name.startswith('pf13-library-') and not any(root.iterdir()), root
    assert sha((CACHE/'obsidian-1.15.1-arm64.tar.gz').read_bytes()) == ARCHIVE_SHA
    with Registry() as registry:
        vault, records, ids, assets = prepare(root, registry.fake_base)
        dump(root/'fixture.json', {'mode': opts.mode, 'ids': ids, 'base': registry.fake_base, 'loopback': registry.base, 'assets': assets,
                                    'entryHead': cli('git', 'rev-parse', 'HEAD'), 'sourceDiff': cli('git', 'diff', '--', 'src')})
        with start_host(root) as proc, sync_playwright() as pw:
            end = time.monotonic() + 40
            while True:
                with socket.socket() as probe:
                    if probe.connect_ex(('127.0.0.1', CDP)) == 0:
                        break
                assert proc.poll() is None and time.monotonic() < end, 'Native host did not start CDP'
                time.sleep(0.1)
            browser = pw.chromium.connect_over_cdp(f'http://127.0.0.1:{CDP}', timeout=5000)
            context, = browser.contexts
            page = next((p for p in context.pages if p.url.startswith('app://obsidian.md/index.html')), None)
            if page is None:
                page = context.wait_for_event('page', timeout=15000) if not context.pages else context.pages[0]
            page.wait_for_url('app://obsidian.md/index.html*', timeout=20000)
            page.wait_for_function('globalThis.app?.vault?.adapter && globalThis.app?.workspace?.layoutReady', timeout=20000)
            assert page.evaluate('app.vault.adapter.basePath') == str(vault)
            assert page.title().endswith('Obsidian 1.15.1'), page.title()
            page.set_default_timeout(5000)
            m = Matrix(root, vault, records, ids, registry, context, page)
            try:
                m.boot()
                getattr(m, opts.mode)()
            finally:
                try:
                    if page.evaluate('!!window.__pf13Library'):
                        m.final()
                finally:
                    page.evaluate('() => {require("@electron/remote").app.quit();}')
                    assert proc.wait(timeout=30) == 0
        for case, rid in ids.items():
            frozen = root/'final'/f'{case}.json'
            if frozen.exists():
                assert frozen.read_bytes() == (records/f'{rid}.json').read_bytes(), case
        for asset, digest in assets.items():
            assert sha((vault/'.obsidian/plugins/radiprotocol'/asset).read_bytes()) == digest, asset
        dump(root/'post-quit.json', {'records': {case: sha((records/f'{rid}.json').read_bytes()) for case, rid in ids.items()},
                                     'assets': assets, 'httpPosts': sum(e['method'] == 'POST' for e in registry.events)})


if __name__ == '__main__':
    main()
