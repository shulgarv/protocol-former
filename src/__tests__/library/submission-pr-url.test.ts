import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseSubmitResponse, parseStatusResponse } from '../../library/submission-client';
import { parseSubmissionPrUrl, openSubmissionPrUrl } from '../../library/submission-pr-url';
import { LibrarySubmissionService } from '../../library/submission-service';
import { isSubmissionRecord, requestDigest, type SubmissionRecord } from '../../library/submission-model';
import { LibraryView } from '../../views/library-view';
import { LibrarySubmitModal } from '../../views/library-submit-modal';

const RID = '01234567-89ab-cdef-0123-456789abcdef';
const PR = 'https://github.com/shulgarv/radiprotocol-library-backend/pull/12';
const LEGACY_PR = 'https://github.com/vegacepticon/radiprotocol-library-backend/pull/12';
const UNSAFE = [
  'javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,unsafe',
  PR.replace('https:', 'http:'), '/shulgarv/radiprotocol-library-backend/pull/12',
  PR.replace('https:', ''), 'not a URL', '',
  PR.replace('github.com', 'user:pass@github.com'), PR.replace('github.com', '@github.com'),
  PR.replace('github.com', 'github.com.evil.test'), PR.replace('github.com', 'evil.test'),
  PR.replace('github.com', 'github.com@evil.test'), PR.replace('github.com', 'github.com:8443'),
  PR.replace('github.com', 'github.com:443'), PR.replace('github.com', 'github.com.'),
  PR.replace('shulgarv', 'unrelated'), PR.replace('radiprotocol-library-backend', 'protocol-former'),
  PR.replace('/pull/', '/issues/'), PR + '/files', PR + '?redirect=evil', PR + '#issuecomment-1',
  PR.replace('/12', '/0'), PR.replace('/12', '/-1'), PR.replace('/12', '/1e2'),
  PR.replace('/12', '/12oops'), PR.replace('/12', '/01'), PR.replace('/12', '/9007199254740992'),
  PR.replace('/pull/12', '/x/../pull/12'), PR.replace('shulgarv', '%73hulgarv'),
  PR.replace('/pull/', '\\pull\\'), ' ' + PR, PR + '\n', PR.replace('github', 'git\thub'),
];
afterEach(() => { vi.unstubAllGlobals(); });

class El {
  children: El[] = [];
  text = '';
  cls = '';
  listeners = new Map<string, () => void>();
  createDiv(opts: { cls?: string; text?: string } = {}) { return this.createEl('div', opts); }
  createEl(_tag: string, opts: { cls?: string; text?: string } = {}) {
    const el = new El(); el.cls = opts.cls ?? ''; el.text = opts.text ?? ''; this.children.push(el); return el;
  }
  empty() { this.children = []; }
  setAttr() {}
  setText(text: string) { this.text = text; }
  addEventListener(event: string, fn: () => void) { this.listeners.set(event, fn); }
  all(): El[] { return [this, ...this.children.flatMap(el => el.all())]; }
}
async function harness(state: SubmissionRecord['state'] = 'sending', prUrl?: string) {
  const files: Record<string, string> = {};
  const adapter = {
    exists: vi.fn(async (p: string) => p in files || Object.keys(files).some(f => f.startsWith(p + '/'))),
    read: vi.fn(async (p: string) => files[p]),
    write: vi.fn(async (p: string, data: string) => { files[p] = data; }),
    list: vi.fn(async () => ({ files: Object.keys(files), folders: [] })),
  };
  const post = vi.fn(async () => ({ status: 200, bodyText: JSON.stringify({ ok: true, requestId: RID, prUrl: PR, branch: 'submit/x' }) }));
  const get = vi.fn(async () => ({ status: 200, bodyText: JSON.stringify({ ok: true, status: 'pending', prUrl: PR }) }));
  const app = { vault: { adapter, createFolder: vi.fn(async () => undefined) } };
  const service = new LibrarySubmissionService(app as never, post, get);
  const payload: SubmissionRecord['payload'] = { requestId: RID, release: { manifest: { packageId: 'synthetic', releaseVersion: '1.0.0' } }, meta: { requestId: RID, title: 'Synthetic', description: '', categories: ['chest'], authorDisplayName: '', publicSharingConfirmed: true, rightsConfirmed: true } };
  const record: SubmissionRecord = {
    schema: 'radiprotocol.submission-record', version: 1, requestId: RID, state,
    createdAt: '2026-11-30T00:00:00Z', updatedAt: '2026-11-30T00:00:00Z',
    registryKey: 'https://frozen.test', sourceDocumentId: 'synthetic', sourceProtocolPath: 'synthetic.rp.json',
    packageId: 'synthetic', releaseVersion: '1.0.0', payload, digest: await requestDigest(payload),
    receipt: prUrl === undefined ? null : { prUrl, prNumber: 12, branch: 'submit/x', reused: false, degraded: false, receivedAt: '2026-11-30T00:00:00Z' }, lastError: null,
  };
  await service.records.write(record);
  return { service, post, get, record, adapter, files };
}
const plugin = (service?: LibrarySubmissionService) => ({ librarySubmissionService: service, i18n: { t: (key: string) => key } });
function renderRecord(service: LibrarySubmissionService, record: SubmissionRecord) {
  const view = new LibraryView({} as never, plugin(service) as never);
  const shell = view as unknown as { submissionsListEl: El; renderSubmissionRecord(record: SubmissionRecord): void };
  shell.submissionsListEl = new El(); shell.renderSubmissionRecord(record);
  return shell.submissionsListEl.all();
}
function renderSuccess(prUrl: string) {
  const modal = new LibrarySubmitModal({} as never, plugin() as never, { manifest: { packageId: 'synthetic' } } as never, { registryBaseUrl: 'https://frozen.test', sourceDocumentId: 'synthetic', sourceProtocolPath: 'synthetic.rp.json' });
  const shell = modal as unknown as { contentEl: El; renderSuccess(id: string, url: string): void };
  shell.contentEl = new El(); shell.renderSuccess(RID, prUrl);
  return shell.contentEl.all();
}

describe('shared submission PR URL policy', () => {
  it.each([PR, LEGACY_PR])('accepts the verified current/legacy repository: %s', value => {
    expect(parseSubmissionPrUrl(value)).toEqual({ url: value, number: 12 });
  });
  it.each(UNSAFE)('rejects without repairing: %j', value => { expect(parseSubmissionPrUrl(value)).toBeNull(); });
  it.each([undefined, null, 12, {}, []])('rejects non-string: %j', value => { expect(parseSubmissionPrUrl(value)).toBeNull(); });
  it.each(UNSAFE)('the final opener independently refuses: %j', value => {
    const open = vi.fn(); vi.stubGlobal('window', { open });
    openSubmissionPrUrl(value); expect(open).not.toHaveBeenCalled();
  });
});
describe('network PR URL boundaries preserve successful facts', () => {
  it.each([undefined, null, 12, {}, []])('POST success without a usable string link retains the outcome: %j', prUrl => {
    expect(parseSubmitResponse({ status: 200, bodyText: JSON.stringify({ ok: true, requestId: RID, prUrl }) })).toMatchObject({ ok: true, prUrl: '', prNumber: null });
  });
  it.each(UNSAFE)('POST success retains receipt facts but strips unsafe URL: %j', prUrl => {
    expect(parseSubmitResponse({ status: 200, bodyText: JSON.stringify({ ok: true, requestId: RID, prUrl, prNumber: 12, branch: 'submit/x', reused: true }) })).toMatchObject({ ok: true, requestId: RID, prUrl: '', prNumber: 12, branch: 'submit/x', reused: true });
  });
  it.each(UNSAFE)('GET retains moderation facts but strips unsafe URL: %j', prUrl => {
    expect(parseStatusResponse({ status: 200, bodyText: JSON.stringify({ ok: true, status: 'merged', published: true, prUrl, prNumber: 12 }) })).toMatchObject({ status: 'ok', remote: 'merged', published: true, prUrl: '', prNumber: 12 });
  });
  it.each([PR, LEGACY_PR])('POST and GET preserve safe URLs: %s', prUrl => {
    expect(parseSubmitResponse({ status: 200, bodyText: JSON.stringify({ ok: true, requestId: RID, prUrl }) })).toMatchObject({ ok: true, prUrl, prNumber: 12 });
    expect(parseStatusResponse({ status: 200, bodyText: JSON.stringify({ ok: true, status: 'pending', prUrl }) })).toMatchObject({ status: 'ok', remote: 'pending', prUrl });
  });
  it('confirmed POST without a usable URL is not a new send opportunity', async () => {
    const h = await harness('failed');
    h.post.mockResolvedValueOnce({ status: 200, bodyText: JSON.stringify({ ok: true, requestId: RID, prUrl: 'javascript:unsafe', prNumber: 12 }) });
    expect((await h.service.retry(RID)).status).toBe('ok');
    const saved = (await h.service.records.read(RID))!;
    expect(saved).toMatchObject({ state: 'pending', receipt: { prUrl: '', prNumber: 12 } });
    expect(isSubmissionRecord(saved)).toBe(true);
    expect((await h.service.retry(RID)).status).toBe('invalid-input');
    expect(h.post).toHaveBeenCalledOnce();
  });
  it.each(['pending', 'closed', 'merged'] as const)('GET %s keeps status/receipt with an unusable link and never POSTs', async status => {
    const h = await harness();
    h.get.mockResolvedValueOnce({ status: 200, bodyText: JSON.stringify({ ok: true, status, prUrl: 'javascript:unsafe', prNumber: 12, published: status === 'merged' }) });
    expect((await h.service.reconcile(RID)).status).toBe('ok');
    const saved = (await h.service.records.read(RID))!;
    expect(saved.state).toBe(status === 'pending' ? 'pending' : status === 'closed' ? 'rejected' : 'published');
    if (status === 'pending') expect(saved.receipt).toMatchObject({ prUrl: '', prNumber: 12 });
    expect((await h.service.retry(RID)).status).toBe('invalid-input');
    expect(h.post).not.toHaveBeenCalled();
  });
});
describe('saved receipt + actual view/modal external-opening boundaries', () => {
  it.each(['javascript:unsafe', 'https://evil.test/pull/12', ''])('keeps an old unsafe receipt visible but inert: %j', async prUrl => {
    const h = await harness('pending', prUrl); h.adapter.write.mockClear();
    const [saved] = await h.service.records.list();
    expect(saved).toMatchObject({ state: 'pending', receipt: { prUrl, prNumber: 12 } });
    const els = renderRecord(h.service, saved!);
    expect(els.some(el => el.text === 'library.submissionStatePending')).toBe(true);
    expect(els.some(el => el.text === 'library.submissionPrUnavailable')).toBe(true);
    expect(els.some(el => el.cls === 'radi-library-submission-pr')).toBe(false);
    expect(els.some(el => el.cls === 'radi-library-submission-check')).toBe(true);
    expect(els.some(el => el.cls === 'radi-library-submission-retry')).toBe(false);
    expect((await h.service.retry(RID)).status).toBe('invalid-input');
    expect(h.adapter.write).not.toHaveBeenCalled(); expect(h.post).not.toHaveBeenCalled(); expect(h.get).not.toHaveBeenCalled();
  });
  it.each(['javascript:unsafe', 'https://evil.test/pull/12', ''])('success screen has no unsafe opener but keeps Done: %j', prUrl => {
    const els = renderSuccess(prUrl);
    expect(els.some(el => el.text === 'library.submissionPrUnavailable')).toBe(true);
    expect(els.some(el => el.text === 'library.submissionOpenPr')).toBe(false);
    expect(els.some(el => el.text === 'library.submitSuccessDone')).toBe(true);
  });
  it.each([PR, LEGACY_PR])('opens safe old and new receipts in both surfaces: %s', async prUrl => {
    const open = vi.fn(); vi.stubGlobal('window', { open });
    const h = await harness('pending', prUrl);
    const saved = (await h.service.records.read(RID))!;
    const row = renderRecord(h.service, saved);
    row.find(el => el.text === 'library.submissionOpenPr')!.listeners.get('click')!();
    renderSuccess(prUrl).find(el => el.text === 'library.submissionOpenPr')!.listeners.get('click')!();
    expect(open.mock.calls).toEqual([[prUrl, '_blank', 'noopener,noreferrer'], [prUrl, '_blank', 'noopener,noreferrer']]);
  });
  it.each(['', 'javascript:old-unsafe'])('explicit safe GET repairs an unusable receipt URL without replacing its other facts: %j', async prUrl => {
    const h = await harness('pending', prUrl);
    const before = structuredClone(h.record);
    expect((await h.service.reconcile(RID)).status).toBe('ok');
    const saved = (await h.service.records.read(RID))!;
    expect(saved.receipt).toEqual({ ...before.receipt, prUrl: PR, prNumber: 12 });
    expect(saved.payload).toEqual(before.payload); expect(saved.digest).toBe(before.digest);
    expect(saved.registryKey).toBe(before.registryKey); expect(saved.requestId).toBe(before.requestId);
    expect(renderRecord(h.service, saved).some(el => el.text === 'library.submissionOpenPr')).toBe(true);
    expect((await h.service.retry(RID)).status).toBe('invalid-input');
    expect(h.post).not.toHaveBeenCalled(); expect(h.get).toHaveBeenCalledOnce();
  });
  it('unsafe POST followed by a safe GET restores the link, never sends again', async () => {
    const h = await harness('failed');
    h.post.mockResolvedValueOnce({ status: 200, bodyText: JSON.stringify({ ok: true, requestId: RID, prUrl: 'javascript:unsafe' }) });
    expect((await h.service.retry(RID)).status).toBe('ok');
    expect((await h.service.records.read(RID))?.receipt?.prUrl).toBe('');
    await h.service.reconcile(RID);
    expect((await h.service.records.read(RID))?.receipt?.prUrl).toBe(PR);
    expect(h.post).toHaveBeenCalledOnce(); expect(h.get).toHaveBeenCalledOnce();
  });
  it.each(['closed', 'merged'] as const)('GET %s can repair the link while resolving a pending receipt', async status => {
    const h = await harness('pending', '');
    h.get.mockResolvedValueOnce({ status: 200, bodyText: JSON.stringify({ ok: true, status, prUrl: PR }) });
    await h.service.reconcile(RID);
    expect((await h.service.records.read(RID))?.receipt?.prUrl).toBe(PR);
    expect(h.post).not.toHaveBeenCalled();
  });
  it.each([LEGACY_PR, 'javascript:unsafe'])('GET never replaces an already valid receipt URL: %j', async prUrl => {
    const h = await harness('pending', PR);
    h.get.mockResolvedValueOnce({ status: 200, bodyText: JSON.stringify({ ok: true, status: 'pending', prUrl }) });
    const before = structuredClone(h.record.receipt);
    await h.service.reconcile(RID);
    expect((await h.service.records.read(RID))?.receipt).toEqual(before);
    expect(h.post).not.toHaveBeenCalled();
  });
  it('revalidates the mutable saved receipt at click time, not just render time', async () => {
    const open = vi.fn(); vi.stubGlobal('window', { open });
    const h = await harness('pending', PR);
    const row = renderRecord(h.service, h.record);
    h.record.receipt!.prUrl = 'javascript:changed-after-render';
    row.find(el => el.text === 'library.submissionOpenPr')!.listeners.get('click')!();
    expect(open).not.toHaveBeenCalled();
    expect(h.post).not.toHaveBeenCalled();
  });
});
