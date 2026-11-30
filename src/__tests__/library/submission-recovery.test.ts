import { describe, expect, it, vi } from 'vitest';
const notices = vi.hoisted(() => [] as string[]);
vi.mock('obsidian', async importOriginal => ({
  ...await importOriginal<typeof import('obsidian')>(),
  Notice: class { constructor(message: string) { notices.push(message); } },
}));
import { LibrarySubmissionService } from '../../library/submission-service';
import { LibraryView } from '../../views/library-view';
import { requestDigest, type SubmissionRecord } from '../../library/submission-model';

const RID = '01234567-89ab-cdef-0123-456789abcdef';
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>(r => { resolve = r; }); return { promise, resolve }; }
async function harness(state: SubmissionRecord['state'] = 'sending') {
  const files: Record<string, string> = {};
  const adapter = {
    exists: vi.fn(async (p: string) => p in files || Object.keys(files).some(f => f.startsWith(p + '/'))),
    read: vi.fn(async (p: string) => files[p]),
    write: vi.fn(async (p: string, data: string) => { files[p] = data; }),
    list: vi.fn(async () => ({ files: Object.keys(files), folders: [] })),
  };
  const post = vi.fn(async (_url: string, _body: string) => ({ status: 200, bodyText: JSON.stringify({ ok: true, requestId: RID, prUrl: 'https://github.com/shulgarv/radiprotocol-library-backend/pull/1', branch: 'submit/x' }) }));
  const get = vi.fn(async (_url: string) => ({ status: 200, bodyText: JSON.stringify({ ok: true, requestId: RID, status: 'pending' }) }));
  const app = { vault: { adapter, createFolder: vi.fn(async () => undefined) } };
  const service = new LibrarySubmissionService(app as never, post, get);
  const payload = { requestId: RID, release: { manifest: { packageId: 'p', releaseVersion: '1.0.0' } }, meta: { requestId: RID, title: 'Synthetic', description: '', categories: ['chest'], authorDisplayName: 'a', note: '', publicSharingConfirmed: true, rightsConfirmed: true } } as SubmissionRecord['payload'];
  const record: SubmissionRecord = { schema: 'radiprotocol.submission-record', version: 1, requestId: RID, state, createdAt: '2026-11-30T00:00:00Z', updatedAt: '2026-11-30T00:00:00Z', registryKey: 'https://frozen.test', sourceDocumentId: 'doc', sourceProtocolPath: 'p.rp.json', packageId: 'p', releaseVersion: '1.0.0', payload, digest: await requestDigest(payload), receipt: null, lastError: null };
  await service.records.write(record);
  return { service, adapter, post, get, record, files, app };
}
it('restarts from a persisted sending record without network until explicit GET and preserves uncertainty on failure', async () => {
  const h = await harness();
  const restartedPost = vi.fn(h.post);
  const restartedGet = vi.fn(h.get);
  const restarted = new LibrarySubmissionService(h.app as never, restartedPost, restartedGet);
  const [record] = await restarted.records.list();
  expect(restarted.displayState(record!)).toBe('outcome_unknown');
  expect(restartedPost).not.toHaveBeenCalled();
  expect(restartedGet).not.toHaveBeenCalled();
  restartedGet.mockResolvedValueOnce({ status: 502, bodyText: '{}' });
  expect((await restarted.reconcile(RID)).status).toBe('check-failed');
  expect((await restarted.retry(RID)).status).toBe('invalid-input');
  expect(restarted.displayState((await restarted.records.read(RID))!)).toBe('outcome_unknown');
  expect((await restarted.reconcile(RID)).status).toBe('ok');
  expect((await restarted.records.read(RID))?.state).toBe('pending');
  expect(restartedPost).not.toHaveBeenCalled();
  expect(restartedGet).toHaveBeenCalledTimes(2);
});
it.each(['handleReconcile', 'handleRetry'] as const)('real LibraryView %s reports a local read error without a rejected UI promise or network', async action => {
  const h = await harness(action === 'handleRetry' ? 'failed' : 'sending');
  const t = vi.fn((key: string, params?: Record<string, string>) => `${key}${params ? JSON.stringify(params) : ''}`);
  const view = new LibraryView({} as never, { librarySubmissionService: h.service, i18n: { t } } as never);
  const shell = view as unknown as { handleReconcile(id: string): Promise<void>; handleRetry(id: string): Promise<void>; refresh(): Promise<boolean> };
  shell.refresh = vi.fn(async () => true);
  notices.length = 0;
  h.adapter.read.mockRejectedValueOnce(new Error('synthetic private local IO detail'));
  await expect(shell[action](RID)).resolves.toBeUndefined();
  expect(t).toHaveBeenCalledWith('library.submissionRecordReadFailed');
  expect(notices).toHaveLength(1);
  expect(notices[0]).toContain(action === 'handleRetry' ? 'library.submitError' : 'library.submissionCheckFailed');
  expect(notices[0]).not.toContain('synthetic private');
  expect(shell.refresh).toHaveBeenCalledOnce();
  expect(h.get).not.toHaveBeenCalled();
  expect(h.post).not.toHaveBeenCalled();
});
describe('interrupted submission recovery', () => {
  it('lists without network or writes and exposes an orphan as unknown, not retryable', async () => {
    const h = await harness(); h.adapter.write.mockClear();
    const [record] = await h.service.records.list();
    expect(h.service.displayState(record!)).toBe('outcome_unknown');
    expect((await h.service.retry(RID)).status).toBe('invalid-input');
    expect(h.post).not.toHaveBeenCalled(); expect(h.get).not.toHaveBeenCalled(); expect(h.adapter.write).not.toHaveBeenCalled();
  });
  it.each([['pending', 'pending'], ['closed', 'rejected'], ['merged', 'approved_pending_publish'], ['no_pr', 'outcome_unknown'], ['not_found', 'failed']] as const)('GET %s recovers to %s without POST', async (remote, state) => {
    const h = await harness(); h.get.mockResolvedValue({ status: 200, bodyText: JSON.stringify({ ok: true, status: remote }) });
    const r = await h.service.reconcile(RID); expect(r.status).toBe('ok');
    expect((await h.service.records.read(RID))?.state).toBe(state); expect(h.post).not.toHaveBeenCalled();
    expect(h.get).toHaveBeenCalledWith(`https://frozen.test/api/submissions/${RID}`);
  });
  it.each([429, 502, 200])('unverified GET %s keeps retry locked across checks', async status => {
    const h = await harness(); h.get.mockResolvedValue({ status, bodyText: JSON.stringify({ ok: true, status: 'unverifiable', degraded: true }) });
    await h.service.reconcile(RID); await h.service.reconcile(RID);
    expect((await h.service.records.read(RID))?.state).toBe('sending'); expect((await h.service.retry(RID)).status).toBe('invalid-input'); expect(h.post).not.toHaveBeenCalled();
  });
  it('verified no_pr permits only explicit frozen retry', async () => {
    const h = await harness(); h.get.mockResolvedValue({ status: 200, bodyText: JSON.stringify({ ok: true, status: 'no_pr' }) });
    await h.service.reconcile(RID); expect(h.post).not.toHaveBeenCalled();
    expect((await h.service.retry(RID)).status).toBe('ok');
    expect(h.post).toHaveBeenCalledWith('https://frozen.test/api/submit', JSON.stringify(h.record.payload, null, 2));
    const saved = await h.service.records.read(RID); expect(saved?.digest).toBe(h.record.digest); expect(saved?.sourceDocumentId).toBe('doc');
  });
  it('claims ownership before read and holds it through final persistence', async () => {
    const h = await harness('failed'); const readGate = deferred<void>(); const originalRead = h.adapter.read.getMockImplementation()!;
    h.adapter.read.mockImplementation(async p => { await readGate.promise; return originalRead(p); });
    const first = h.service.retry(RID);
    expect((await h.service.retry(RID)).status).toBe('invalid-input'); expect((await h.service.reconcile(RID)).status).toBe('in-flight');
    const postGate = deferred<{ status: number; bodyText: string }>(); h.post.mockImplementation(() => postGate.promise); readGate.resolve();
    await vi.waitFor(() => expect(h.post).toHaveBeenCalledOnce());
    expect(h.service.displayState((await h.service.records.list())[0]!)).toBe('sending');
    expect((await h.service.reconcile(RID)).status).toBe('in-flight');
    postGate.resolve({ status: 200, bodyText: JSON.stringify({ ok: true, requestId: RID, prUrl: 'https://github.com/shulgarv/radiprotocol-library-backend/pull/1', branch: 'submit/x' }) });
    expect((await first).status).toBe('ok'); expect((await h.service.records.read(RID))?.state).toBe('pending'); expect(h.get).not.toHaveBeenCalled();
  });
  it('holds ownership during a delayed digest before allowing a POST', async () => {
    const h = await harness('failed');
    const gate = deferred<void>();
    const digest = globalThis.crypto.subtle.digest.bind(globalThis.crypto.subtle);
    const spy = vi.spyOn(globalThis.crypto.subtle, 'digest').mockImplementation(async (algorithm, data) => {
      await gate.promise;
      return digest(algorithm, data);
    });
    const run = h.service.retry(RID);
    try {
      await vi.waitFor(() => expect(spy).toHaveBeenCalledOnce());
      expect((await h.service.retry(RID)).status).toBe('invalid-input');
      expect((await h.service.reconcile(RID)).status).toBe('in-flight');
      expect(h.post).not.toHaveBeenCalled();
      expect(h.get).not.toHaveBeenCalled();
      gate.resolve();
      expect((await run).status).toBe('ok');
      expect(h.post).toHaveBeenCalledOnce();
    } finally {
      gate.resolve();
      await run;
      spy.mockRestore();
    }
  });
  it('network rejection of recovery GET preserves retry lock and releases ownership for another check', async () => {
    const h = await harness();
    h.get.mockRejectedValueOnce(new Error('synthetic offline'));
    expect((await h.service.reconcile(RID)).status).toBe('check-failed');
    expect((await h.service.records.read(RID))?.state).toBe('sending');
    expect((await h.service.retry(RID)).status).toBe('invalid-input');
    expect((await h.service.reconcile(RID)).status).toBe('ok');
    expect(h.post).not.toHaveBeenCalled();
  });
  it('persist failure sends nothing and releases ownership', async () => {
    const h = await harness('failed'); h.adapter.write.mockRejectedValueOnce(new Error('disk full'));
    expect((await h.service.retry(RID)).status).toBe('persist-failed'); expect(h.post).not.toHaveBeenCalled();
    expect((await h.service.retry(RID)).status).toBe('ok');
  });
  it.each(['rejected', 'approved_pending_publish', 'published'] as const)('terminal %s cannot be downgraded to retryable by no_pr', async state => {
    const h = await harness(state); h.get.mockResolvedValue({ status: 200, bodyText: JSON.stringify({ ok: true, status: 'no_pr' }) });
    await h.service.reconcile(RID); expect((await h.service.retry(RID)).status).toBe('invalid-input'); expect(h.post).not.toHaveBeenCalled();
  });
});

class El {
  children: El[] = [];
  text = '';
  cls = '';
  listeners = new Map<string, () => void>();
  createDiv(opts: { cls?: string; text?: string } = {}) { return this.createEl('div', opts); }
  createEl(_tag: string, opts: { cls?: string; text?: string } = {}) { const el = new El(); el.cls = opts.cls ?? ''; el.text = opts.text ?? ''; this.children.push(el); return el; }
  setAttr() {}
  setText(text: string) { this.text = text; }
  addEventListener(event: string, fn: () => void) { this.listeners.set(event, fn); }
  all(): El[] { return [this, ...this.children.flatMap(el => el.all())]; }
}
it('real LibraryView renders orphan unknown + GET, live POST sending, and recovered explicit retry', async () => {
  const h = await harness();
  const plugin = { librarySubmissionService: h.service, i18n: { t: (key: string) => key } };
  const view = new LibraryView({} as never, plugin as never);
  const shell = view as unknown as { submissionsListEl: El; renderSubmissionRecord(record: SubmissionRecord): void; handleReconcile(id: string): Promise<void>; refresh(): Promise<boolean> };
  shell.refresh = vi.fn(async () => true);
  const render = async () => { shell.submissionsListEl = new El(); shell.renderSubmissionRecord((await h.service.records.read(RID))!); return shell.submissionsListEl.all(); };
  let elements = await render();
  expect(elements.find(el => el.cls === 'radi-library-submission-state')?.text).toBe('library.submissionStateUnknown');
  expect(elements.some(el => el.cls === 'radi-library-submission-retry')).toBe(false);
  h.get.mockResolvedValue({ status: 200, bodyText: JSON.stringify({ ok: true, status: 'no_pr' }) });
  elements.find(el => el.cls === 'radi-library-submission-check')!.listeners.get('click')!();
  await vi.waitFor(() => expect(shell.refresh).toHaveBeenCalledOnce());
  expect(h.get).toHaveBeenCalledOnce(); expect(h.post).not.toHaveBeenCalled();
  elements = await render(); expect(elements.some(el => el.cls === 'radi-library-submission-retry')).toBe(true);
  const gate = deferred<{ status: number; bodyText: string }>(); h.post.mockImplementation(() => gate.promise);
  const active = h.service.retry(RID); await vi.waitFor(() => expect(h.post).toHaveBeenCalledOnce());
  elements = await render(); expect(elements.find(el => el.cls === 'radi-library-submission-state')?.text).toBe('library.submissionStateSending');
  expect(elements.some(el => el.cls === 'radi-library-submission-check')).toBe(false);
  gate.resolve({ status: 200, bodyText: JSON.stringify({ ok: true, requestId: RID, prUrl: 'https://github.com/shulgarv/radiprotocol-library-backend/pull/1', branch: 'submit/x' }) });
  await active;
});

it('GET ownership blocks overlapping retry and GET until its outcome is persisted', async () => {
  const h = await harness(); const gate = deferred<{ status: number; bodyText: string }>();
  h.get.mockImplementation(() => gate.promise);
  const first = h.service.reconcile(RID);
  expect((await h.service.reconcile(RID)).status).toBe('in-flight');
  expect((await h.service.retry(RID)).status).toBe('invalid-input');
  gate.resolve({ status: 200, bodyText: JSON.stringify({ ok: true, status: 'no_pr' }) });
  expect((await first).status).toBe('ok'); expect(h.get).toHaveBeenCalledOnce(); expect(h.post).not.toHaveBeenCalled();
});
it('final POST persist remains owned and a failed final write recovers via GET only', async () => {
  const h = await harness('failed'); const gate = deferred<void>(); const write = h.adapter.write.getMockImplementation()!;
  h.adapter.write.mockImplementation(async (p, data) => {
    if (JSON.parse(data).state === 'pending') { await gate.promise; throw new Error('disk full'); }
    await write(p, data);
  });
  const first = h.service.retry(RID);
  await vi.waitFor(() => expect(h.adapter.write).toHaveBeenCalledTimes(3));
  expect((await h.service.retry(RID)).status).toBe('invalid-input');
  expect((await h.service.reconcile(RID)).status).toBe('in-flight');
  gate.resolve(); expect((await first).status).toBe('persist-failed');
  const saved = (await h.service.records.read(RID))!;
  expect(saved.state).toBe('sending'); expect(h.service.displayState(saved)).toBe('outcome_unknown');
  expect((await h.service.retry(RID)).status).toBe('invalid-input');
  h.adapter.write.mockImplementation(write);
  expect((await h.service.reconcile(RID)).status).toBe('ok'); expect(h.post).toHaveBeenCalledOnce();
});
it('read failure releases ownership without a POST or guessed result', async () => {
  const h = await harness(); h.adapter.read.mockRejectedValueOnce(new Error('unreadable'));
  await expect(h.service.reconcile(RID)).rejects.toThrow();
  expect((await h.service.reconcile(RID)).status).toBe('ok'); expect(h.post).not.toHaveBeenCalled();
});
