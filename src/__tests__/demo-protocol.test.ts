import { describe, expect, it, vi } from 'vitest';
import type { App } from 'obsidian';
import { TFile, TFolder } from '../__mocks__/obsidian';
import { createDemoProtocolDocument, DEMO_PROTOCOL_FILE, ensureDemoProtocol } from '../protocol/demo-protocol';
import { DEMO_NOTE_FILE, DEMO_NOTE_MARKER, ensureDemoNote } from '../utils/demo-note';
import { ProtocolDocumentParser } from '../protocol/protocol-document-parser';
import { GraphValidator } from '../graph/graph-validator';
import { ProtocolRunner } from '../runner/protocol-runner';
import { RunnerOutput } from '../runner/runner-output';

function makeVault(seed: Record<string, string> = {}) {
  const files = { ...seed };
  const entries = new Map<string, TFile | TFolder>();
  for (const p of Object.keys(files)) entries.set(p, new TFile(p));
  const vault = {
    configDir: '.config',
    getAbstractFileByPath: vi.fn((p: string) => entries.get(p) ?? null),
    adapter: { exists: vi.fn(async (p: string) => entries.has(p)) },
    createFolder: vi.fn(async (p: string) => { entries.set(p, new TFolder(p)); }),
    create: vi.fn(async (p: string, text: string) => {
      if (entries.has(p)) throw new Error('Already exists');
      files[p] = text;
      const file = new TFile(p); entries.set(p, file); return file;
    }),
    read: vi.fn(async (file: TFile) => files[file.path]!),
    modify: vi.fn(),
  };
  return { app: { vault } as unknown as App, vault, files, entries };
}

describe('opt-in synthetic demo', () => {
  it.each(['en', 'ru'] as const)('parses, validates and runs to real example text (%s)', locale => {
    const doc = createDemoProtocolDocument(locale);
    const parsed = new ProtocolDocumentParser().parse(JSON.stringify(doc), DEMO_PROTOCOL_FILE);
    expect(parsed.success).toBe(true);
    if (!parsed.success) throw new Error(parsed.error);
    expect(new GraphValidator().validate(parsed.graph)).toEqual([]);
    const runner = new ProtocolRunner(); runner.start(parsed.graph);
    expect(runner.getState()).toMatchObject({ status: 'at-node', accumulatedText: '' });
    expect(runner.chooseAnswer('demo-answer')).toBe(true);
    expect(runner.getState()).toMatchObject({ status: 'complete', finalText: locale === 'ru' ? 'Демонстрационный текст добавлен. Это не медицинское заключение.' : 'Demo text inserted. This is not a medical report.' });
  });

  it('creates a demo and exercises its real parser → runner → output pipeline against a synthetic bound note', async () => {
    const { app, files } = makeVault();
    const note = await ensureDemoNote(app);
    const protocol = await ensureDemoProtocol(app, 'Protocols', 'en');
    const parsed = new ProtocolDocumentParser().parse(files[protocol.path]!, protocol.path);
    if (!parsed.success) throw new Error(parsed.error);
    const runner = new ProtocolRunner(); runner.start(parsed.graph); runner.chooseAnswer('demo-answer');
    const state = runner.getState(); if (state.status !== 'complete') throw new Error('Demo did not complete');
    const original = files[note.path]!;
    files['unrelated.md'] = 'untouched';
    const output = new RunnerOutput({
      withLock: async operation => operation(),
      read: async () => files[note.path]!,
      process: async transform => { files[note.path] = transform(files[note.path]!); },
      isCurrent: () => true,
    });
    output.accept({ text: state.finalText, separator: runner.getInitialTextSeparator(), hasSyntheticLeadingSeparator: false });
    await output.flush(); await output.flush();
    expect(files[note.path]).toBe(original + state.finalText);
    expect(files['unrelated.md']).toBe('untouched'); expect(output.isBlocked()).toBe(false);
  });

  it('creates only on invocation and reuses an edited demo across locale changes and concurrent clicks', async () => {
    const { app, vault, files } = makeVault();
    expect(vault.create).not.toHaveBeenCalled();
    const [first, second] = await Promise.all([ensureDemoProtocol(app, 'Protocols', 'en'), ensureDemoProtocol(app, 'Protocols', 'ru')]);
    expect(first).toBe(second); expect(vault.create).toHaveBeenCalledTimes(1);
    const p = `Protocols/${DEMO_PROTOCOL_FILE}`;
    const doc = JSON.parse(files[p]!); doc.title = 'My edited demo'; files[p] = JSON.stringify(doc);
    await ensureDemoProtocol(app, 'Protocols', 'ru');
    expect(JSON.parse(files[p]!).title).toBe('My edited demo');
    expect(vault.modify).not.toHaveBeenCalled();
  });

  it.each(['{}', 'not json'])('never overwrites an unrelated or invalid protocol (%s)', async raw => {
    const p = `Protocols/${DEMO_PROTOCOL_FILE}`;
    const { app, vault, files } = makeVault({ [p]: raw });
    await expect(ensureDemoProtocol(app, 'Protocols', 'en')).rejects.toThrow();
    expect(files[p]).toBe(raw); expect(vault.create).not.toHaveBeenCalled();
  });

  it.each(['', '../outside', '/absolute', 'C:\\outside', 'Protocols/../outside', '.config', '.config/plugins', 'https://example.test', 'Protocols\nOther'])('rejects unsafe/disabled roots before writing: %s', async root => {
    const { app, vault } = makeVault();
    await expect(ensureDemoProtocol(app, root, 'en')).rejects.toThrow();
    expect(vault.create).not.toHaveBeenCalled(); expect(vault.createFolder).not.toHaveBeenCalled();
  });

  it('does not replace a collision appearing after the initial existence check', async () => {
    const { app, vault, files, entries } = makeVault();
    const p = `Protocols/${DEMO_PROTOCOL_FILE}`;
    vault.create.mockImplementationOnce(async () => { files[p] = 'external'; entries.set(p, new TFile(p)); throw new Error('Already exists'); });
    await expect(ensureDemoProtocol(app, 'Protocols', 'en')).rejects.toThrow();
    expect(files[p]).toBe('external'); expect(vault.modify).not.toHaveBeenCalled();
  });

  it('creates/reuses a marked demo note, preserving its edits and serializing clicks', async () => {
    const { app, vault, files } = makeVault();
    const [one, two] = await Promise.all([ensureDemoNote(app), ensureDemoNote(app)]);
    expect(one).toBe(two); expect(vault.create).toHaveBeenCalledTimes(1);
    files[DEMO_NOTE_FILE] += '\nuser edit';
    await ensureDemoNote(app);
    expect(files[DEMO_NOTE_FILE]).toContain(DEMO_NOTE_MARKER); expect(files[DEMO_NOTE_FILE]).toContain('user edit');
    expect(vault.modify).not.toHaveBeenCalled();
  });

  it('rejects an unrelated note or folder without overwriting it', async () => {
    const { app, vault, files, entries } = makeVault({ [DEMO_NOTE_FILE]: 'my existing text' });
    await expect(ensureDemoNote(app)).rejects.toThrow();
    expect(files[DEMO_NOTE_FILE]).toBe('my existing text');
    entries.set(DEMO_NOTE_FILE, new TFolder(DEMO_NOTE_FILE));
    await expect(ensureDemoNote(app)).rejects.toThrow();
    expect(vault.create).not.toHaveBeenCalled();
  });

  it('allows a retry after a failed create without fabricating a file', async () => {
    const { app, vault } = makeVault();
    vault.create.mockRejectedValueOnce(new Error('Disk unavailable'));
    await expect(ensureDemoProtocol(app, 'Protocols', 'en')).rejects.toThrow('Disk unavailable');
    const file = await ensureDemoProtocol(app, 'Protocols', 'en');
    expect(file.path).toBe(`Protocols/${DEMO_PROTOCOL_FILE}`);
  });
});
