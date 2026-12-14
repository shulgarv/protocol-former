import { beforeEach, describe, expect, it, vi } from 'vitest';
const confirmations = vi.hoisted(() => [] as Array<{
  resolve(value: string): void;
  options: Record<string, unknown>;
  close: ReturnType<typeof vi.fn>;
}>);
vi.mock('../../views/confirm-modal', () => ({
  ConfirmModal: class {
    result: Promise<string>;
    close: ReturnType<typeof vi.fn>;
    constructor(_app: unknown, options: Record<string, unknown>) {
      let resolve!: (value: string) => void;
      this.result = new Promise((done) => { resolve = done; });
      this.close = vi.fn(() => resolve('cancel'));
      confirmations.push({ resolve, options, close: this.close });
    }
    open(): void {}
  },
}));
import {
  deferred,
  getFillModalInstances,
  getPickerMockInstances,
  makeBaseApp,
  makeBasePlugin,
  makeEl,
  resetFillModalInstances,
  resetPickerMockInstances,
  type MockEl,
} from '../runner/runner-renderer-host-fixtures';

vi.mock('obsidian', async () => {
  const fixtures = await import('../runner/runner-renderer-host-fixtures');
  return fixtures.createObsidianModuleMock();
});
vi.mock('../../views/snippet-tree-picker', async () => {
  const fixtures = await import('../runner/runner-renderer-host-fixtures');
  return fixtures.createSnippetTreePickerMock();
});
vi.mock('../../views/snippet-fill-in-modal', async () => {
  const fixtures = await import('../runner/runner-renderer-host-fixtures');
  return fixtures.createSnippetFillInModalMock();
});

import { TFile } from 'obsidian';
import type { ProtocolGraph, RPEdge, RPNode } from '../../graph/graph-model';
import { ProtocolRunner } from '../../runner/protocol-runner';
import { RunnerSessionHost, type RunnerSessionHostOptions } from '../../views/runner-session-host';
import { WriteMutex } from '../../utils/write-mutex';

function graph(nodes: RPNode[], edges: RPEdge[]): ProtocolGraph {
  const adjacency = new Map<string, string[]>();
  const reverseAdjacency = new Map<string, string[]>();
  for (const edge of edges) {
    adjacency.set(edge.fromNodeId, [...(adjacency.get(edge.fromNodeId) ?? []), edge.toNodeId]);
    reverseAdjacency.set(edge.toNodeId, [...(reverseAdjacency.get(edge.toNodeId) ?? []), edge.fromNodeId]);
  }
  return {
    canvasFilePath: 'Protocols/test.rp.json',
    nodes: new Map(nodes.map((node) => [node.id, node])),
    edges,
    adjacency,
    reverseAdjacency,
    startNodeId: 'start',
  };
}

const base = { x: 0, y: 0, width: 100, height: 60 };

function answerGraph(openingSeparator?: 'newline' | 'space'): ProtocolGraph {
  return graph([
    { ...base, id: 'start', kind: 'start' },
    { ...base, id: 'seed', kind: 'text-block', content: 'Opening', radiprotocol_separator: openingSeparator },
    { ...base, id: 'question', kind: 'question', questionText: 'Choose' },
    { ...base, id: 'answer', kind: 'answer', answerText: 'Finding' },
  ], [
    { id: 'start-seed', fromNodeId: 'start', toNodeId: 'seed' },
    { id: 'seed-question', fromNodeId: 'seed', toNodeId: 'question' },
    { id: 'question-answer', fromNodeId: 'question', toNodeId: 'answer' },
  ]);
}

function answerWithDownstreamTextGraph(answerText = 'Finding'): ProtocolGraph {
  return graph([
    { ...base, id: 'start', kind: 'start' },
    { ...base, id: 'question', kind: 'question', questionText: 'Choose' },
    { ...base, id: 'answer', kind: 'answer', answerText },
    { ...base, id: 'tail', kind: 'text-block', content: 'Tail' },
  ], [
    { id: 'start-question', fromNodeId: 'start', toNodeId: 'question' },
    { id: 'question-answer', fromNodeId: 'question', toNodeId: 'answer' },
    { id: 'answer-tail', fromNodeId: 'answer', toNodeId: 'tail' },
  ]);
}

function freeTextDraftGraph(includePreset = false): ProtocolGraph {
  return graph([
    { ...base, id: 'start', kind: 'start' },
    { ...base, id: 'question', kind: 'question', questionText: 'Describe' },
    {
      ...base,
      id: 'free-a',
      kind: 'answer',
      answerText: 'First free-text prompt',
      freeText: true,
    },
    {
      ...base,
      id: 'free-b',
      kind: 'answer',
      answerText: 'Second free-text prompt',
      freeText: true,
    },
    ...(includePreset
      ? [{ ...base, id: 'preset', kind: 'answer' as const, answerText: 'Preset' }]
      : []),
  ], [
    { id: 'start-question', fromNodeId: 'start', toNodeId: 'question' },
    { id: 'question-free-a', fromNodeId: 'question', toNodeId: 'free-a' },
    { id: 'question-free-b', fromNodeId: 'question', toNodeId: 'free-b' },
    ...(includePreset
      ? [{ id: 'question-preset', fromNodeId: 'question', toNodeId: 'preset' }]
      : []),
  ]);
}

function freeTextWithDownstreamGraph(): ProtocolGraph {
  return graph([
    { ...base, id: 'start', kind: 'start' },
    { ...base, id: 'question', kind: 'question', questionText: 'Describe' },
    {
      ...base,
      id: 'free',
      kind: 'answer',
      answerText: 'Authored prompt only',
      freeText: true,
      radiprotocol_separator: 'space',
    },
    { ...base, id: 'tail', kind: 'text-block', content: 'Tail' },
  ], [
    { id: 'start-question', fromNodeId: 'start', toNodeId: 'question' },
    { id: 'question-free', fromNodeId: 'question', toNodeId: 'free' },
    { id: 'free-tail', fromNodeId: 'free', toNodeId: 'tail' },
  ]);
}

function freeTextMixedGraph(): ProtocolGraph {
  return graph([
    { ...base, id: 'start', kind: 'start' },
    { ...base, id: 'question', kind: 'question', questionText: 'Describe' },
    {
      ...base,
      id: 'free',
      kind: 'answer',
      answerText: 'Free-text prompt',
      freeText: true,
    },
    { ...base, id: 'preset', kind: 'answer', answerText: 'Preset' },
  ], [
    { id: 'start-question', fromNodeId: 'start', toNodeId: 'question' },
    { id: 'question-free', fromNodeId: 'question', toNodeId: 'free' },
    { id: 'question-preset', fromNodeId: 'question', toNodeId: 'preset' },
  ]);
}

function loopGraph(): ProtocolGraph {
  return graph([
    { ...base, id: 'start', kind: 'start' },
    { ...base, id: 'loop', kind: 'question', questionText: 'Repeat?', loop: true },
    { ...base, id: 'body', kind: 'answer', answerText: 'Body' },
    { ...base, id: 'end', kind: 'text-block', content: 'End' },
  ], [
    { id: 'start-loop', fromNodeId: 'start', toNodeId: 'loop' },
    { id: 'loop-body', fromNodeId: 'loop', toNodeId: 'body' },
    { id: 'body-loop', fromNodeId: 'body', toNodeId: 'loop' },
    { id: 'loop-exit', fromNodeId: 'loop', toNodeId: 'end', label: 'Finish', isLoopExit: true },
  ]);
}

// BFS hop distances are non-monotonic on loop-authored protocols: «q3» sits at
// hop 2 (shortcut q1→q3) while the real walk reaches it AFTER «q2» (hop 3), so
// the raw percent would drop 74 → 50 mid-walk and visibly shrink the bar.
function progressShrinkGraph(): ProtocolGraph {
  return graph([
    { ...base, id: 'start', kind: 'start' },
    { ...base, id: 'q1', kind: 'question', questionText: 'First?' },
    { ...base, id: 'a1', kind: 'answer', answerText: 'A1' },
    { ...base, id: 'q2', kind: 'question', questionText: 'Second?' },
    { ...base, id: 'a2', kind: 'answer', answerText: 'A2' },
    { ...base, id: 'q3', kind: 'question', questionText: 'Last?' },
    { ...base, id: 'a3', kind: 'answer', answerText: 'A3' },
  ], [
    { id: 'start-q1', fromNodeId: 'start', toNodeId: 'q1' },
    { id: 'q1-a1', fromNodeId: 'q1', toNodeId: 'a1' },
    { id: 'a1-q2', fromNodeId: 'a1', toNodeId: 'q2' },
    { id: 'q2-a2', fromNodeId: 'q2', toNodeId: 'a2' },
    { id: 'a2-q3', fromNodeId: 'a2', toNodeId: 'q3' },
    { id: 'q1-q3', fromNodeId: 'q1', toNodeId: 'q3', label: 'shortcut' },
    { id: 'q3-a3', fromNodeId: 'q3', toNodeId: 'a3' },
  ]);
}

function snippetGraph(fileBound: boolean): ProtocolGraph {
  return graph([
    { ...base, id: 'start', kind: 'start' },
    {
      ...base,
      id: 'snippet',
      kind: 'snippet',
      ...(fileBound ? { radiprotocol_snippetPath: 'report.md' } : { subfolderPath: 'Chest' }),
    },
  ], [
    { id: 'start-snippet', fromNodeId: 'start', toNodeId: 'snippet' },
  ]);
}

function selectReport(): void {
  const picker = getPickerMockInstances()[0]!;
  (picker.options.onSelect as (result: { relativePath: string }) => void)({ relativePath: 'report.md' });
}

const reportTemplate = {
  kind: 'md-template', name: 'report', path: 'Snippets/Chest/report.md',
  template: 'Value: {{value}}', validationError: null,
  placeholders: [{ id: 'value', label: 'Value', type: 'free-text' }],
};

interface Harness {
  host: RunnerSessionHost;
  root: MockEl;
  app: ReturnType<typeof makeBaseApp>;
  plugin: ReturnType<typeof makeBasePlugin>;
  protocolFile: TFile;
  targetNote: TFile;
  onRequestClose: ReturnType<typeof vi.fn>;
  notify: ReturnType<typeof vi.fn>;
  withTargetNoteLock: ReturnType<typeof vi.fn>;
}

function makeFile(path: string): TFile {
  return Object.assign(new TFile(), { path });
}

function harness(
  runtimeGraph: ProtocolGraph,
  rawDocument = '{}',
  enableDraft = false,
  optionOverrides: Partial<RunnerSessionHostOptions> = {},
): Harness {
  const plugin = makeBasePlugin();
  const app = makeBaseApp(plugin);
  const protocolFile = makeFile('Protocols/test.rp.json');
  const targetNote = makeFile('notes/target.md');
  app.vault.getAbstractFileByPath.mockImplementation((path: string) => {
    if (path === protocolFile.path) return protocolFile;
    if (path === targetNote.path) return targetNote;
    if (path === 'Snippets/report.md') return makeFile(path);
    return null;
  });
  app.vault.read.mockImplementation(async (file: { path: string }) =>
    file.path === protocolFile.path ? rawDocument : 'Seed\n');
  plugin.protocolDocumentParser.parse.mockReturnValue({ success: true, graph: runtimeGraph });
  const onRequestClose = vi.fn();
  const notify = vi.fn();
  const withTargetNoteLock = vi.fn(async (_path: string, operation: () => Promise<void>) => operation());
  const options: RunnerSessionHostOptions = {
    app: app as any,
    protocolPath: protocolFile.path,
    targetNote,
    protocolDocumentStore: plugin.protocolDocumentStore as any,
    protocolDocumentParser: plugin.protocolDocumentParser as any,
    snippetService: plugin.snippetService as any,
    getTextSeparator: () => 'newline',
    getSnippetFolderPath: () => 'Snippets',
    isRunnerDraftEnabled: () => enableDraft,
    withTargetNoteLock,
    t: plugin.i18n.t.bind(plugin.i18n),
    notify,
    onRequestClose,
    ...optionOverrides,
  };
  return {
    host: new RunnerSessionHost(options),
    root: makeEl('div'),
    app,
    plugin,
    protocolFile,
    targetNote,
    onRequestClose,
    notify,
    withTargetNoteLock,
  };
}

function hintKeys(root: MockEl): string[] {
  return root.querySelectorAll('.rp-runner-key-hint-key').map(el => el._text);
}

async function flushMicrotasks(turns = 8): Promise<void> {
  for (let index = 0; index < turns; index += 1) await Promise.resolve();
}

beforeEach(() => {
  confirmations.length = 0;
  resetFillModalInstances();
  resetPickerMockInstances();
});

describe('RunnerSessionHost conclusion draft', () => {
  function typeDraft(h: Harness, text: string): MockEl {
    const area = h.root.querySelector('.rp-runner-draft')!.querySelector('textarea')!;
    area.value = text;
    area.dispatchEvent({ type: 'input' });
    return area;
  }

  function bindEditor(h: Harness) {
    let text = 'ABCDEF';
    let cursor = { line: 0, ch: 3 };
    const editor = {
      getValue: () => text,
      getCursor: vi.fn(() => cursor),
      posToOffset: (pos: { line: number; ch: number }) =>
        text.split('\n').slice(0, pos.line).reduce((total, line) => total + line.length + 1, 0) + pos.ch,
      offsetToPos: (offset: number) => {
        const lines = text.slice(0, offset).split('\n');
        return { line: lines.length - 1, ch: lines.at(-1)!.length };
      },
      replaceRange: vi.fn((inserted: string, pos: { line: number; ch: number }) => {
        const offset = editor.posToOffset(pos);
        text = text.slice(0, offset) + inserted + text.slice(offset);
      }),
      setCursor: vi.fn((pos: { line: number; ch: number }) => { cursor = pos; }),
    };
    const save = vi.fn(async () => {});
    h.app.workspace.iterateAllLeaves.mockImplementation((callback: any) => callback({
      view: { file: h.targetNote, editor, getMode: () => 'source', save },
    }));
    return { editor, save, getText: () => text };
  }

  async function insert(h: Harness): Promise<void> {
    await (h.host as any).insertConclusionDraft();
  }

  function integratedSession(raw = '{}', protocol = answerGraph()) {
    const home = makeEl();
    const surface = {
      afterRender: vi.fn(), answering: false, available: true,
      beginManual: vi.fn<(_confirm: () => void) => void>(), finishManual: vi.fn(),
    };
    const h = harness(protocol, raw, true, { integrated: {
      surface, draftParent: home as unknown as HTMLElement, revealDraft: async focus => focus(),
    } });
    const bound = bindEditor(h);
    const press = (code: string) => h.host.handleKeydown({ code, target: h.root, preventDefault() {} } as unknown as KeyboardEvent);
    return { h, home, surface, bound, press };
  }

  function integratedPicker() {
    return integratedSession('{}', graph([
      { ...base, id: 'start', kind: 'start' },
      { ...base, id: 'q', kind: 'question', questionText: 'First' },
      { ...base, id: 'folder', kind: 'snippet', subfolderPath: 'Chest' },
      { ...base, id: 'next', kind: 'question', questionText: 'Next' },
      { ...base, id: 'done', kind: 'answer', answerText: 'Done' },
    ], [
      { id: 'start-q', fromNodeId: 'start', toNodeId: 'q' },
      { id: 'select', fromNodeId: 'q', toNodeId: 'folder' },
      { id: 'continue', fromNodeId: 'folder', toNodeId: 'next' },
      { id: 'finish', fromNodeId: 'next', toNodeId: 'done' },
    ]));
  }

  it.each([true, false])('opens the scoped picker in a modal and restores keyboard focus after insertion (fill=%s)', async fill => {
    const { h, bound, press } = integratedPicker();
    h.plugin.snippetService.load.mockResolvedValue(fill ? reportTemplate : { ...reportTemplate, template: 'Plain', placeholders: [] });
    await h.host.mount(h.root as unknown as HTMLElement);
    expect(press('Digit1')).toBe(true);
    expect(h.host.hasOpenChildModal()).toBe(true);
    expect(h.root.querySelector('.rp-stp-runner-session-host')).toBeNull();
    expect(getPickerMockInstances()[0]!.options.rootPath).toBe('Snippets/Chest');
    expect(press('KeyZ')).toBe(false);
    const before = h.root.focusCount;
    selectReport();
    await flushMicrotasks(20);
    if (fill) {
      getFillModalInstances()[0]!.__resolve('Filled');
      await flushMicrotasks(20);
    }
    expect(getPickerMockInstances()[0]!.unmounted).toBe(true);
    expect(h.host.hasOpenChildModal()).toBe(false);
    expect(h.root.focusCount).toBeGreaterThan(before);
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('Next');
    expect(press('Digit1')).toBe(true);
    await flushMicrotasks(20);
    expect(bound.getText()).toBe(`ABCDEF\n${fill ? 'Filled' : 'Plain'}\nDone`);
    h.host.dispose();
  });

  it('cancels the modal back to its question, ignoring a late selection', async () => {
    const { h, bound, press } = integratedPicker();
    const pending = deferred<typeof reportTemplate>();
    h.plugin.snippetService.load.mockReturnValue(pending.promise);
    await h.host.mount(h.root as unknown as HTMLElement);
    press('Digit1');
    selectReport();
    h.host['snippetModal']!.close();
    pending.resolve(reportTemplate);
    await flushMicrotasks();
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('First');
    expect(getFillModalInstances()).toHaveLength(0);
    expect(bound.save).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it('integrates a minimal question and separate block draft, inserting at the bound end, not the cursor', async () => {
    const { h, home, bound, press } = integratedSession(JSON.stringify({ conclusionDraftBlocks: [
      { title: 'Result:', items: ['One'] }, { title: 'Next:', items: [] },
    ] }));
    await h.host.mount(h.root as unknown as HTMLElement);
    expect(h.root.querySelector('.rp-runner-draft')).toBeNull();
    expect(h.root.querySelector('.rp-runner-session-header')).toBeNull();
    expect(h.root.querySelector('.rp-runner-session-footer-btn-row')).toBeNull();
    expect(h.root.querySelector('.rp-runner-session-footer')!.querySelector('button')).toBeNull();
    expect(hintKeys(h.root)).toEqual([]);
    expect(h.host.hasUninsertedDraft()).toBe(false);
    const fields = home.querySelectorAll('.rp-runner-draft-input');
    expect(press('KeyC')).toBe(true);
    expect(fields[0]!.focusCount).toBe(1);
    fields[1]!.value = 'Two';
    fields[1]!.dispatchEvent({ type: 'input' });
    expect(h.host.hasUninsertedDraft()).toBe(true);
    await insert(h);
    expect(bound.getText()).toBe('ABCDEF\n\nResult:\nOne\n\nNext:\nTwo');
    expect(h.host.hasUninsertedDraft()).toBe(false);
    expect(bound.save).toHaveBeenCalledOnce();
    h.host.dispose();
    expect(home.querySelector('.rp-runner-draft')).toBeNull();
  });

  it('flushes the opening before manual input, advances once without duplicating text and keeps completion visible', async () => {
    const { h, surface, bound, press } = integratedSession();
    await h.host.mount(h.root as unknown as HTMLElement);
    expect(press('KeyF')).toBe(true);
    await flushMicrotasks(20);
    expect(bound.getText()).toBe('ABCDEF\nOpening');
    const confirm = surface.beginManual.mock.calls[0]![0];
    bound.editor.replaceRange('\nHandwritten', bound.editor.offsetToPos(bound.getText().length));
    confirm();
    await flushMicrotasks();
    expect(h.root.hasClass('rp-integrated-complete')).toBe(true);
    expect(h.root.querySelector('.rp-complete-heading')).toBeNull();
    expect(h.onRequestClose).not.toHaveBeenCalled();
    expect(press('KeyZ')).toBe(true);
    confirm(); // stale confirmation after a history change
    await flushMicrotasks();
    expect(h.root.hasClass('rp-integrated-complete')).toBe(false);
    expect(h.root.querySelector('.rp-answer-btn')).not.toBeNull();
    expect(bound.getText()).toBe('ABCDEF\nOpening\nHandwritten');
    h.host.dispose();
  });

  it('does not enter manual mode after a failed opening write or late save', async () => {
    const failed = integratedSession();
    failed.bound.save.mockRejectedValueOnce(new Error('synthetic failure'));
    await failed.h.host.mount(failed.h.root as unknown as HTMLElement);
    failed.press('KeyF');
    await flushMicrotasks(20);
    expect(failed.surface.beginManual).not.toHaveBeenCalled();
    expect(failed.h.host.hasCloseProtection()).toBe(true);
    failed.h.host.dispose();
    const late = integratedSession();
    const saving = deferred<void>();
    late.bound.save.mockImplementation(() => saving.promise);
    await late.h.host.mount(late.h.root as unknown as HTMLElement);
    late.press('KeyF');
    await flushMicrotasks();
    late.h.host.dispose();
    saving.resolve();
    await flushMicrotasks();
    expect(late.surface.beginManual).not.toHaveBeenCalled();
  });

  it('can be disabled and stays below the answer zone when enabled', async () => {
    const disabled = harness(answerGraph());
    await disabled.host.mount(disabled.root as unknown as HTMLElement);
    expect(disabled.root.querySelector('.rp-runner-draft')).toBeNull();
    disabled.host.dispose();
    const h = harness(answerGraph(), '{}', true);
    await h.host.mount(h.root as unknown as HTMLElement);
    const draft = h.root.querySelector('.rp-runner-draft-container')!;
    expect(h.root.children.indexOf(draft)).toBeGreaterThan(h.root.children.indexOf(h.root.querySelector('.rp-runner-session-actions')!));
    expect(h.host.hasUninsertedDraft()).toBe(false);
    h.host.dispose();
  });

  it('seeds the conclusion draft from the protocol preset as soon as the session starts', async () => {
    const rawDocument = JSON.stringify({
      schema: 'radiprotocol.protocol',
      version: 1,
      conclusionDraftItems: ['  Liver is not enlarged  ', '', 'No free fluid'],
    });
    const h = harness(answerGraph(), rawDocument, true);
    await h.host.mount(h.root as unknown as HTMLElement);
    const lines = h.root.querySelectorAll('.rp-runner-draft-line');
    expect(lines.map((line) => line.value)).toEqual(['Liver is not enlarged', 'No free fluid']);
    expect(h.root.querySelector('.rp-runner-draft')!.querySelector('textarea')!.value).toBe('');
    expect(h.host.hasUninsertedDraft()).toBe(false);
    h.host.dispose();
  });

  it('starts with a blank draft when the protocol has no preset', async () => {
    const h = harness(answerGraph(), '{}', true);
    await h.host.mount(h.root as unknown as HTMLElement);
    expect(h.root.querySelectorAll('.rp-runner-draft-row')).toHaveLength(0);
    expect(h.host.hasUninsertedDraft()).toBe(false);
    h.host.dispose();
  });

  it('inserts all text including pending input at the bound editor cursor, retaining it for repeat insertion', async () => {
    const h = harness(answerGraph(), '{}', true);
    const bound = bindEditor(h);
    await h.host.mount(h.root as unknown as HTMLElement);
    typeDraft(h, 'Line one\nLine two');
    expect(h.host.hasUninsertedDraft()).toBe(true);
    await insert(h);
    expect(bound.getText()).toBe('ABCLine one\nLine twoDEF');
    expect(bound.editor.replaceRange).toHaveBeenCalledWith('Line one\nLine two', { line: 0, ch: 3 });
    expect(h.withTargetNoteLock).toHaveBeenCalledWith(h.targetNote.path, expect.any(Function));
    expect(h.app.vault.modify).not.toHaveBeenCalled();
    expect(h.host.hasUninsertedDraft()).toBe(false);
    expect(h.root.querySelector('.rp-runner-draft')!.querySelector('textarea')!.value).toBe('Line one\nLine two');
    await insert(h);
    expect(bound.getText()).toBe('ABCLine one\nLine twoLine one\nLine twoDEF');
    typeDraft(h, 'Changed');
    expect(h.host.hasUninsertedDraft()).toBe(true);
    h.host.dispose();
  });

  it('preserves drafts through Back/Redo and keeps completion open', async () => {
    vi.useFakeTimers();
    try {
      const h = harness(answerGraph(), '{}', true);
      await h.host.mount(h.root as unknown as HTMLElement);
      const textarea = typeDraft(h, 'Keep conclusion');
      h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      vi.runAllTimers();
      expect(h.onRequestClose).not.toHaveBeenCalled();
      expect(h.root.querySelector('.rp-runner-draft')!.querySelector('textarea')).toBe(textarea);
      for (const key of ['ArrowLeft', 'ArrowRight']) {
        h.host.handleKeydown({ key, ctrlKey: true, target: null, preventDefault() {} } as KeyboardEvent);
        expect(textarea.value).toBe('Keep conclusion');
      }
      vi.runAllTimers();
      expect(h.onRequestClose).not.toHaveBeenCalled();
      h.host.dispose();
    } finally { vi.useRealTimers(); }
  });

  it('holds completion after self-check and preserves checked items on rerender', async () => {
    const h = harness(answerGraph(), JSON.stringify({ selfCheckEnabled: true, selfCheckItems: ['Review'] }), true);
    await h.host.mount(h.root as unknown as HTMLElement);
    typeDraft(h, 'Conclusion');
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    const checkbox = h.root.querySelector('input')!;
    checkbox.checked = true;
    checkbox.dispatchEvent({ type: 'change' });
    expect(h.onRequestClose).not.toHaveBeenCalled();
    (h.host as any).render();
    expect(h.root.querySelector('input')!.checked).toBe(true);
    h.host.dispose();
  });

  it('blocks self-check completion for an unsubmitted alternative answer', async () => {
    const h = harness(freeTextDraftGraph(true), JSON.stringify({ selfCheckEnabled: true, selfCheckItems: ['Review'] }));
    await h.host.mount(h.root as unknown as HTMLElement);
    (h.host as any).handleAnswerDraftChange('free-b', 'Alternative');
    await (h.host as any).handleAnswerClick((h.host as any).graph.nodes.get('preset'));
    const checkbox = h.root.querySelector('input')!;
    checkbox.checked = true;
    checkbox.dispatchEvent({ type: 'change' });
    expect(h.onRequestClose).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it('retains unsubmitted text through Back and Redo without marking history dirty', async () => {
    const h = harness(freeTextDraftGraph(true));
    await h.host.mount(h.root as unknown as HTMLElement);
    (h.host as any).handleAnswerDraftChange('free-a', 'Alternative');
    await (h.host as any).handleAnswerClick((h.host as any).graph.nodes.get('preset'));
    (h.host as any).handleKeyAction({ kind: 'back' });
    expect((h.host as any).answerDrafts.get('free-a')).toBe('Alternative');
    expect(h.host.hasCloseProtection()).toBe(true);
    (h.host as any).handleKeyAction({ kind: 'redo' });
    expect(h.host.hasCloseProtection()).toBe(true);
    h.host.dispose();
  });

  it('does not treat an answer in loop history as unsubmitted work', async () => {
    const h = harness(freeTextLoopGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    const field = h.root.querySelector('.rp-free-text-answer-textarea')!;
    field.value = 'Historical';
    field.dispatchEvent({ type: 'input' });
    h.root.querySelector('.rp-free-text-answer-submit')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    h.root.querySelector('.rp-step-back-btn')!.dispatchEvent({ type: 'click' });
    expect(h.root.querySelector('.rp-step-redo-btn')).not.toBeNull();
    expect(h.host.hasCloseProtection()).toBe(false);
    h.host.requestClose();
    expect(confirmations).toHaveLength(0);
    expect(h.onRequestClose).toHaveBeenCalledTimes(1);
    h.host.dispose();
  });

  it('clears protection only for the successfully accepted free-text answer', async () => {
    const h = harness(freeTextDraftGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    (h.host as any).handleAnswerDraftChange('free-a', 'Accepted');
    await (h.host as any).handleAnswerClick((h.host as any).graph.nodes.get('free-a'), 'Accepted');
    expect(h.host.hasCloseProtection()).toBe(false);
    h.host.requestClose();
    expect(confirmations).toHaveLength(0);
    h.host.dispose();
  });

  it('retains failed output after clipboard failure and cancellable close', async () => {
    const h = harness(answerGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    h.app.vault.process.mockRejectedValueOnce(new Error('Synthetic failure'));
    await (h.host as any).handleAnswerClick((h.host as any).graph.nodes.get('answer'));
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard unavailable'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    try {
      expect(h.root.querySelector('p')?.textContent).toBe(h.plugin.i18n.t('inlineRunner.noteWriteFailed'));
      expect(h.root.querySelector('pre')?.textContent).toBe('Opening\nFinding');
      const copy = h.root.querySelectorAll('.rp-answer-btn').find(el =>
        el.textContent === h.plugin.i18n.t('selfCheck.copyResult'))!;
      copy.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      expect(writeText).toHaveBeenCalledWith('Opening\nFinding');
      expect(h.host.hasCloseProtection()).toBe(true);
      expect(h.notify).toHaveBeenCalledWith(h.plugin.i18n.t('selfCheck.copyFailed'));
      h.host.requestClose();
      expect(confirmations).toHaveLength(1);
      confirmations[0]!.resolve('cancel');
      await flushMicrotasks();
      expect(h.host.isMounted()).toBe(true);
      expect(h.host.hasCloseProtection()).toBe(true);
      expect(h.onRequestClose).not.toHaveBeenCalled();
    } finally { vi.unstubAllGlobals(); h.host.dispose(); }
  });

  it('protects unsubmitted alternative answers through completion and cancellation', async () => {
    vi.useFakeTimers();
    try {
      const h = harness(freeTextDraftGraph(true));
      await h.host.mount(h.root as unknown as HTMLElement);
      (h.host as any).handleAnswerDraftChange('free-a', 'Keep alternative');
      await (h.host as any).handleAnswerClick((h.host as any).graph.nodes.get('preset'));
      vi.runAllTimers();
      expect(h.onRequestClose).not.toHaveBeenCalled();
      h.host.requestClose();
      expect(confirmations).toHaveLength(1);
      confirmations[0]!.resolve('cancel');
      await flushMicrotasks();
      expect((h.host as any).answerDrafts.get('free-a')).toBe('Keep alternative');
      expect(h.onRequestClose).not.toHaveBeenCalled();
      h.host.dispose();
    } finally { vi.useRealTimers(); }
  });

  it('blocks draft insertion without dimming the button and refuses close during automatic output', async () => {
    const h = harness(answerGraph(), '{}', true);
    await h.host.mount(h.root as unknown as HTMLElement);
    typeDraft(h, 'Keep this draft');
    const insert = h.root.querySelector('.rp-runner-draft-insert')!;
    const pending = deferred<string>();
    h.app.vault.process.mockImplementationOnce(() => pending.promise);
    const writing = (h.host as any).handleAnswerClick((h.host as any).graph.nodes.get('answer'));
    await flushMicrotasks();
    expect(insert.disabled).toBe(false);
    insert.click();
    expect(h.withTargetNoteLock).toHaveBeenCalledOnce();
    h.host.requestClose();
    expect(h.onRequestClose).not.toHaveBeenCalled();
    expect(h.notify).toHaveBeenCalled();
    pending.resolve('Seed\nOpening\nFinding');
    await writing;
    h.host.dispose();
  });

  it('warns once on dirty close, supports cancel, and closes only on explicit discard', async () => {
    const h = harness(answerGraph(), '{}', true);
    await h.host.mount(h.root as unknown as HTMLElement);
    typeDraft(h, 'Unsaved');
    h.host.requestClose();
    h.host.requestClose();
    expect(confirmations).toHaveLength(1);
    expect(h.host.hasOpenChildModal()).toBe(true);
    confirmations[0]!.resolve('cancel');
    await flushMicrotasks();
    expect(h.onRequestClose).not.toHaveBeenCalled();
    expect(h.host.hasUninsertedDraft()).toBe(true);
    h.host.requestClose();
    confirmations[1]!.resolve('confirm');
    await flushMicrotasks();
    expect(h.onRequestClose).toHaveBeenCalledTimes(1);
    h.host.dispose();
  });

  it('does not acknowledge failed insertion or write to an unrelated note', async () => {
    const h = harness(answerGraph(), '{}', true);
    await h.host.mount(h.root as unknown as HTMLElement);
    typeDraft(h, 'Unsaved');
    await insert(h);
    expect(h.notify).toHaveBeenCalledWith(h.plugin.i18n.t('runnerDraft.noEditor'));
    expect(h.host.hasUninsertedDraft()).toBe(true);
    const bound = bindEditor(h);
    bound.editor.replaceRange.mockImplementation(() => { throw new Error('readonly'); });
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    await insert(h);
    warning.mockRestore();
    expect(h.host.hasUninsertedDraft()).toBe(true);
    h.host.dispose();
  });

  it('flushes the editor before allowing the next protocol append to read the note', async () => {
    const h = harness(answerGraph(), '{}', true);
    const bound = bindEditor(h);
    let disk = 'ABCDEF';
    h.app.vault.read.mockImplementation(async file => file.path === h.protocolFile.path ? '{}' : disk);
    const saving = deferred<void>();
    bound.save.mockImplementation(async () => { await saving.promise; disk = bound.getText(); });
    await h.host.mount(h.root as unknown as HTMLElement);
    typeDraft(h, 'Conclusion');
    const insertion = insert(h);
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    expect(h.app.vault.modify).not.toHaveBeenCalled();
    expect(h.host.hasUninsertedDraft()).toBe(true);
    saving.resolve();
    await insertion;
    expect(disk).toBe('ABCConclusionDEF');
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(disk).toBe('ABCConclusionDEF\nOpening\nFinding');
    expect(bound.getText()).toBe(disk);
    expect(h.app.vault.process).not.toHaveBeenCalled();
    expect(h.app.vault.modify).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it('does not acknowledge a replacement editor buffer as a confirmed file write', async () => {
    const h = harness(answerGraph());
    const first = bindEditor(h);
    await h.host.mount(h.root as unknown as HTMLElement);
    first.save.mockRejectedValueOnce(new Error('save failed'));
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    const snapshot = first.getText();
    const replacement = bindEditor(h);
    replacement.editor.getValue = () => snapshot;
    // Disk is still the original seed: an identical unsaved buffer is not a receipt.
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.host.hasCloseProtection()).toBe(true);
    expect(h.root.querySelector('pre')?._text).toBe('Opening\nFinding');
    expect(replacement.save).not.toHaveBeenCalled();
    expect(replacement.editor.replaceRange).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it.each([true, false])('blocks retry after failed save and deletion/undo (conclusion=%s)', async conclusion => {
    const h = harness(answerGraph(), '{}', conclusion);
    const bound = bindEditor(h);
    await h.host.mount(h.root as unknown as HTMLElement);
    bound.save.mockRejectedValueOnce(new Error('save failed'));
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    if (conclusion) {
      typeDraft(h, 'Conclusion');
      await insert(h);
    } else {
      h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
    }
    // Simulate undo/removal in the same editor, without tracking editor ranges.
    bound.editor.getValue = () => 'ABCDEF';
    if (conclusion) await insert(h);
    else {
      h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
    }
    warning.mockRestore();
    expect(bound.editor.getValue()).toBe('ABCDEF');
    expect(bound.editor.replaceRange).toHaveBeenCalledTimes(1);
    expect(bound.save).toHaveBeenCalledTimes(1);
    expect(h.host.hasCloseProtection()).toBe(true);
    expect(h.root.querySelectorAll('.rp-answer-btn').some(button =>
      button._text === h.plugin.i18n.t('selfCheck.copyResult'))).toBe(true);
    if (conclusion) {
      expect(h.host.hasUninsertedDraft()).toBe(true);
      expect(h.notify).toHaveBeenCalledWith(h.plugin.i18n.t('runnerDraft.insertUncertain'));
    } else expect((h.host as any).output.isBlocked()).toBe(true);
    h.host.dispose();
  });

  it('retries an unchanged failed save and preserves newer draft edits', async () => {
    const h = harness(answerGraph(), '{}', true);
    const bound = bindEditor(h);
    await h.host.mount(h.root as unknown as HTMLElement);
    typeDraft(h, 'Conclusion');
    bound.save.mockRejectedValueOnce(new Error('save failed'));
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    await insert(h);
    warning.mockRestore();
    typeDraft(h, 'New draft');
    await insert(h);
    expect(bound.getText()).toBe('ABCConclusionDEF');
    expect(bound.save).toHaveBeenCalledTimes(2);
    expect(bound.editor.replaceRange).toHaveBeenCalledTimes(1);
    expect(h.host.hasUninsertedDraft()).toBe(true);
    expect(h.host.hasCloseProtection()).toBe(true);
    h.host.dispose();
  });

  it('blocks a failed editor save retry after unrelated edits', async () => {
    const h = harness(answerGraph(), '{}', true);
    const bound = bindEditor(h);
    await h.host.mount(h.root as unknown as HTMLElement);
    typeDraft(h, 'Conclusion');
    bound.save.mockRejectedValueOnce(new Error('disk write failed'));
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    await insert(h);
    warning.mockRestore();
    expect(h.host.hasUninsertedDraft()).toBe(true);
    expect(h.host.handleKeydown({ key: 'ArrowLeft', ctrlKey: true } as KeyboardEvent)).toBe(false);
    bound.editor.replaceRange(' manual', bound.editor.offsetToPos(bound.getText().length));
    typeDraft(h, 'Changed draft');
    await insert(h);
    expect(bound.getText()).toBe('ABCConclusionDEF manual');
    expect(bound.editor.replaceRange).toHaveBeenCalledTimes(2);
    expect(bound.save).toHaveBeenCalledTimes(1);
    expect(h.notify).toHaveBeenCalledWith(h.plugin.i18n.t('runnerDraft.insertUncertain'));
    expect(h.host.hasCloseProtection()).toBe(true);
    expect(h.host.hasUninsertedDraft()).toBe(true);
    h.host.dispose();
  });

  it('blocks an uncertain draft retry after the original editor closes', async () => {
    const h = harness(answerGraph(), '{}', true);
    const first = bindEditor(h);
    await h.host.mount(h.root as unknown as HTMLElement);
    typeDraft(h, 'Conclusion');
    first.save.mockRejectedValueOnce(new Error('save failed'));
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    await insert(h);
    warning.mockRestore();
    const replacement = bindEditor(h);
    await insert(h);
    expect(replacement.getText()).toBe('ABCDEF');
    expect(replacement.editor.replaceRange).not.toHaveBeenCalled();
    expect(replacement.save).not.toHaveBeenCalled();
    expect(h.notify).toHaveBeenCalledWith(h.plugin.i18n.t('runnerDraft.insertUncertain'));
    expect(h.host.hasUninsertedDraft()).toBe(true);
    h.host.dispose();
  });

  it('keeps the question stable until acknowledgement and shows recovery on failure', async () => {
    const h = harness(answerGraph(), '{}', false);
    const bound = bindEditor(h);
    await h.host.mount(h.root as unknown as HTMLElement);
    const saving = deferred<void>();
    bound.save.mockImplementationOnce(() => saving.promise);
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    const question = h.root.querySelector('.rp-question-text');
    const answer = h.root.querySelector('.rp-answer-btn')!;
    answer.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.root.hasClass('rp-state-content-only')).toBe(false);
    expect(h.root.hasClass('rp-state-actions')).toBe(true);
    expect(h.root.querySelector('.rp-question-text')).toBe(question);
    expect(h.root.querySelector('.rp-answer-btn')).toBe(answer);
    expect(h.root.querySelector('.rp-runner-session-actions')?.getAttribute('aria-busy')).toBe('true');
    answer.dispatchEvent({ type: 'click' });
    expect(bound.editor.replaceRange).toHaveBeenCalledOnce();
    saving.reject(new Error('save failed after editor mutation'));
    await flushMicrotasks();
    warning.mockRestore();
    expect(h.root.querySelector('p')?.textContent).toBe(h.plugin.i18n.t('inlineRunner.noteWriteUncertain'));
    expect(h.root.querySelector('pre')?.textContent).toBe('Opening\nFinding');
    expect(h.root.hasClass('rp-state-actions')).toBe(true);
    expect(h.root.hasClass('rp-state-content-only')).toBe(false);
    expect(h.root.querySelectorAll('.rp-answer-btn').map(button => button._text)).toEqual([
      h.plugin.i18n.t('inlineRunner.retryNoteWrite'),
      h.plugin.i18n.t('selfCheck.copyResult'),
    ]);
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(bound.save).toHaveBeenCalledTimes(2);
    expect(bound.editor.replaceRange).toHaveBeenCalledTimes(1);
    expect(h.root.hasClass('rp-state-actions')).toBe(false);
    expect(h.root.hasClass('rp-state-content-only')).toBe(true);
    h.host.dispose();
  });

  it('ignores detached output recovery buttons after another failure and after disposal', async () => {
    const h = harness(answerGraph());
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await h.host.mount(h.root as unknown as HTMLElement);
      h.app.vault.process.mockRejectedValue(new Error('Synthetic failure'));
      h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      const first = h.root.querySelectorAll('.rp-answer-btn');
      first[0]!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      const second = h.root.querySelectorAll('.rp-answer-btn');
      expect(second).toHaveLength(2);
      expect(second[0]).not.toBe(first[0]);
      for (const button of first) button.dispatchEvent({ type: 'click' });
      expect(h.withTargetNoteLock).toHaveBeenCalledTimes(2);
      h.host.dispose();
      for (const button of second) button.dispatchEvent({ type: 'click' });
      expect(h.withTargetNoteLock).toHaveBeenCalledTimes(2);
      expect(writeText).not.toHaveBeenCalled();
    } finally { warning.mockRestore(); vi.unstubAllGlobals(); h.host.dispose(); }
  });

  it.each(['resolve', 'reject'] as const)('does not report a late clipboard %s to a remounted session', async result => {
    const h = harness(answerGraph());
    const copying = deferred<void>();
    const writeText = vi.fn(() => copying.promise);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await h.host.mount(h.root as unknown as HTMLElement);
      h.app.vault.process.mockRejectedValueOnce(new Error('Synthetic failure'));
      h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      h.root.querySelectorAll('.rp-answer-btn')[1]!.dispatchEvent({ type: 'click' });
      expect(writeText).toHaveBeenCalledWith('Opening\nFinding');
      h.host.dispose();
      await h.host.mount(h.root as unknown as HTMLElement);
      h.notify.mockClear();
      if (result === 'resolve') copying.resolve();
      else copying.reject(new Error('Clipboard unavailable'));
      await flushMicrotasks();
      expect(h.notify).not.toHaveBeenCalled();
    } finally { warning.mockRestore(); vi.unstubAllGlobals(); h.host.dispose(); }
  });

  it('copies the attempted draft, and a detached retry cannot insert a newer draft', async () => {
    const h = harness(answerGraph(), '{}', true);
    const bound = bindEditor(h);
    const writeText = vi.fn();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      await h.host.mount(h.root as unknown as HTMLElement);
      typeDraft(h, 'First draft');
      bound.save.mockRejectedValueOnce(new Error('Synthetic failure'));
      await insert(h);
      typeDraft(h, 'New draft');
      const [retry, copy] = h.root.querySelectorAll('.rp-answer-btn');
      copy!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      expect(writeText).toHaveBeenCalledWith('First draft');
      expect(h.notify).toHaveBeenCalledWith(h.plugin.i18n.t('selfCheck.copied'));
      retry!.dispatchEvent({ type: 'click' });
      expect(h.root.querySelector('p')?.textContent).toBe(h.plugin.i18n.t('protocolRunner.processing'));
      expect(h.root.querySelectorAll('.rp-answer-btn')).toHaveLength(0);
      copy!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      expect(bound.save).toHaveBeenCalledTimes(2);
      expect(h.host.hasUninsertedDraft()).toBe(true);
      retry!.dispatchEvent({ type: 'click' });
      copy!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      expect(bound.getText()).toBe('ABCFirst draftDEF');
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(h.withTargetNoteLock).toHaveBeenCalledTimes(2);
    } finally { warning.mockRestore(); vi.unstubAllGlobals(); h.host.dispose(); }
  });

  it('shows draft recovery actions even after content-only completion', async () => {
    const h = harness(answerGraph(), '{}', true);
    const bound = bindEditor(h);
    await h.host.mount(h.root as unknown as HTMLElement);
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.root.hasClass('rp-state-content-only')).toBe(true);
    typeDraft(h, 'Conclusion after completion');
    bound.save.mockRejectedValueOnce(new Error('draft save failed'));
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    await insert(h);
    warning.mockRestore();
    expect(h.root.hasClass('rp-state-actions')).toBe(true);
    expect(h.root.hasClass('rp-state-content-only')).toBe(false);
    expect(h.root.querySelector('p')?.textContent).toBe(h.plugin.i18n.t('runnerDraft.insertUncertain'));
    expect(h.root.querySelector('pre')).toBeNull();
    expect(hintKeys(h.root)).toEqual(['Esc']);
    expect(h.root.querySelectorAll('.rp-answer-btn').map(button => button._text)).toEqual([
      h.plugin.i18n.t('runnerDraft.insert'),
      h.plugin.i18n.t('selfCheck.copyResult'),
    ]);
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(bound.save).toHaveBeenCalledTimes(3);
    expect(bound.editor.replaceRange).toHaveBeenCalledTimes(2);
    expect(h.root.hasClass('rp-state-actions')).toBe(false);
    expect(h.root.hasClass('rp-state-content-only')).toBe(true);
    h.host.dispose();
  });

  it('retries only editor save after append rejection and later buffer edits', async () => {
    const h = harness(answerGraph(), '{}', false);
    const bound = bindEditor(h);
    await h.host.mount(h.root as unknown as HTMLElement);
    bound.save.mockRejectedValueOnce(new Error('save failed'));
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    warning.mockRestore();
    expect(bound.getText()).toBe('ABCDEF\nOpening\nFinding');
    bound.editor.replaceRange(' manual', bound.editor.offsetToPos(bound.getText().length));
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(bound.getText()).toBe('ABCDEF\nOpening\nFinding manual');
    expect(bound.editor.replaceRange).toHaveBeenCalledTimes(2);
    expect(bound.save).toHaveBeenCalledTimes(1);
    expect(h.host.hasCloseProtection()).toBe(true);
    expect((h.host as any).output.isBlocked()).toBe(true);
    expect(h.app.vault.process).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it('does not lose edits made while queued and rejects duplicate/stale insertions', async () => {
    const h = harness(answerGraph(), '{}', true);
    const bound = bindEditor(h);
    await h.host.mount(h.root as unknown as HTMLElement);
    typeDraft(h, 'Snapshot');
    const gate = deferred<void>();
    h.withTargetNoteLock.mockImplementation(async (_path: string, operation: () => Promise<void>) => {
      await gate.promise;
      await operation();
    });
    const first = insert(h);
    await insert(h);
    typeDraft(h, 'New text');
    expect(hintKeys(h.root)).toEqual([]);
    gate.resolve();
    await first;
    expect(hintKeys(h.root)).toContain('V');
    expect(bound.getText()).toBe('ABCSnapshotDEF');
    expect(h.host.hasUninsertedDraft()).toBe(true);
    const nextGate = deferred<void>();
    h.withTargetNoteLock.mockImplementation(async (_path: string, operation: () => Promise<void>) => {
      await nextGate.promise;
      await operation();
    });
    const stale = insert(h);
    h.host.dispose();
    nextGate.resolve();
    await stale;
    expect(bound.editor.replaceRange).toHaveBeenCalledTimes(1);
  });
});

describe('RunnerSessionHost bootstrap and projection', () => {
  it('has an inert constructor and crosses migration read before raw read and parse', async () => {
    const h = harness(answerGraph());
    const order: string[] = [];
    h.plugin.protocolDocumentStore.read.mockImplementation(async () => { order.push('store'); return {}; });
    h.app.vault.read.mockImplementation(async () => { order.push('vault'); return '{}'; });
    h.plugin.protocolDocumentParser.parse.mockImplementation(() => {
      order.push('parse');
      return { success: true, graph: answerGraph() };
    });

    expect(h.root.children).toHaveLength(0);
    expect(h.plugin.protocolDocumentStore.read).not.toHaveBeenCalled();
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);

    expect(order).toEqual(['store', 'vault', 'parse']);
    expect(h.root.hasClass('rp-runner-session-root')).toBe(true);
    expect(h.root.querySelector('.rp-question-text')?._text).toBe('Choose');
    expect(h.root.querySelector('.rp-runner-session-progress')).not.toBeNull();
  });

  it('dispatches loop and snippet-picker states into common zones', async () => {
    const loop = harness(loopGraph());
    expect(await loop.host.mount(loop.root as unknown as HTMLElement)).toBe(true);
    expect(loop.root.querySelectorAll('.rp-loop-body-btn')).toHaveLength(1);
    expect(loop.root.querySelectorAll('.rp-loop-exit-btn')).toHaveLength(1);
    loop.host.dispose();

    const snippet = harness(snippetGraph(false));
    expect(await snippet.host.mount(snippet.root as unknown as HTMLElement)).toBe(true);
    expect(getPickerMockInstances()).toHaveLength(1);
    expect(snippet.root.querySelector('.rp-stp-runner-session-host')).not.toBeNull();
    expect(snippet.root.hasClass('rp-state-content-only')).toBe(true);
  });
});

describe('RunnerSessionHost progress bar', () => {
  function progressValue(root: MockEl): string {
    const el = root.querySelector('.rp-runner-session-progress');
    return el?.getAttribute('aria-valuenow') ?? '';
  }

  it('keeps the fill, text and accessible value in sync from an explicit start to completion', async () => {
    const h = harness(progressShrinkGraph(), '{}', false, { startNodeId: 'q2' });
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    const bar = h.root.querySelector('.rp-runner-session-progress')!;
    expect(bar.getAttribute('role')).toBe('progressbar');
    expect(bar.getAttribute('aria-valuemin')).toBe('0');
    expect(bar.getAttribute('aria-valuemax')).toBe('100');
    function expectPercent(percent: string): void {
      expect(bar.getAttribute('aria-valuenow')).toBe(percent);
      expect(bar.getAttribute('aria-label')).toBe(h.plugin.i18n.t('protocolRunner.progressLabel', { percent }));
      expect(bar.querySelector('.rp-runner-session-progress-fill')?.style.width).toBe(`${percent}%`);
      expect(bar.querySelector('.rp-runner-session-progress-text')?._text).toBe(`${percent}%`);
    }
    expectPercent('74');
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expectPercent('91'); // q3 is two of three hops from q2, not two of four from start.
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expectPercent('100');
    h.host.dispose();
  });

  function pressArrowLeft(h: Harness): void {
    const event = {
      key: 'ArrowLeft', ctrlKey: true, altKey: false, target: null,
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent;
    expect(h.host.handleKeydown(event)).toBe(true);
  }

  it('never shrinks mid-walk when BFS hop distance drops, and rewinds on Back', async () => {
    const h = harness(progressShrinkGraph());
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);

    // q1 at hop 1 of 4 → 25%
    expect(progressValue(h.root)).toBe('25');
    // → auto-advance lands at q2 (hop 3) → 74%
    h.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(progressValue(h.root)).toBe('74');
    // → q3 sits at hop 2 (shortcut edge) — raw 50% must NOT shrink the bar
    h.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(progressValue(h.root)).toBe('74');

    // Back rewinds the watermark: q2 recomputes to 74…
    pressArrowLeft(h);
    await flushMicrotasks();
    expect(progressValue(h.root)).toBe('74');
    // …and one more Back lands on q1 at 25% again.
    pressArrowLeft(h);
    await flushMicrotasks();
    expect(progressValue(h.root)).toBe('25');

    // Redo restores each node's own position, not the previous high of 74%.
    h.root.querySelector('.rp-step-redo-btn')!.dispatchEvent({ type: 'click' });
    expect(progressValue(h.root)).toBe('74');
    h.root.querySelector('.rp-step-redo-btn')!.dispatchEvent({ type: 'click' });
    expect(progressValue(h.root)).toBe('50');
    h.host.dispose();
  });

  it('ignores a stale Skip button and resets progress on remount', async () => {
    const h = harness(progressShrinkGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    const skip = h.root.querySelector('.rp-skip-btn')!;
    skip.dispatchEvent({ type: 'click' });
    expect(skip.disabled).toBe(true);
    await flushMicrotasks();
    expect(progressValue(h.root)).toBe('74');
    skip.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.root.querySelector('.rp-question-text')?._text).toBe('Second?');
    h.host.dispose();

    const root = makeEl('div');
    await h.host.mount(root as unknown as HTMLElement);
    expect(progressValue(root)).toBe('25');
    h.host.dispose();
  });
});

describe('RunnerSessionHost note deltas and snippets', () => {
  it('flushes the initial accumulator to the note when started from an explicit node', async () => {
    const h = harness(answerGraph());
    // Start at the seed text-block BEFORE the question: its content is
    // auto-appended during start() with no user action, so mount() must write it.
    (h.host as any).options.startNodeId = 'seed';
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    await flushMicrotasks();

    expect(h.app.vault.process).toHaveBeenCalledWith(h.targetNote, expect.any(Function));
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nOpening');
  });

  it('does not write or guard closing a regular protocol before the first action', async () => {
    const h = harness(answerGraph());
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    await flushMicrotasks();
    expect(h.app.vault.process).not.toHaveBeenCalled();
    h.host.requestClose();
    expect(h.onRequestClose).toHaveBeenCalledTimes(1);
  });

  it('uses the opening node separator even when the first answer uses a different separator', async () => {
    const h = harness(answerGraph('space'));
    h.app.vault.read.mockImplementation(async (file: { path: string }) =>
      file.path === h.protocolFile.path ? '{}' : 'Existing.');
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    expect(h.app.vault.process).not.toHaveBeenCalled();
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Existing. Opening\nFinding');
  });

  it('flushes the opening text on a first Skip even when Skip contributes no text', async () => {
    const h = harness(answerGraph());
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    h.root.querySelector('.rp-skip-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nOpening');
  });

  it('flushes a textless first question transition once across Back, Redo and the next answer', async () => {
    const h = harness(graph([
      { ...base, id: 'start', kind: 'start' },
      { ...base, id: 'opening', kind: 'text-block', content: 'Opening' },
      { ...base, id: 'q1', kind: 'question', questionText: 'First question' },
      { ...base, id: 'q2', kind: 'question', questionText: 'Second question' },
      { ...base, id: 'answer', kind: 'answer', answerText: 'Finding' },
    ], [
      { id: 'start-opening', fromNodeId: 'start', toNodeId: 'opening' },
      { id: 'opening-q1', fromNodeId: 'opening', toNodeId: 'q1' },
      { id: 'q1-q2', fromNodeId: 'q1', toNodeId: 'q2' },
      { id: 'q2-answer', fromNodeId: 'q2', toNodeId: 'answer' },
    ]));
    let note = '';
    h.app.vault.read.mockImplementation(async file => file.path === h.protocolFile.path ? '{}' : note);
    h.app.vault.modify.mockImplementation(async (_file, next: string) => { note = next; });
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    h.root.querySelector('.rp-question-transition-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(note).toBe('Opening');
    h.root.querySelector('.rp-step-back-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    h.root.querySelector('.rp-step-redo-btn')!.dispatchEvent({ type: 'click' });
    expect(h.app.vault.modify).toHaveBeenCalledTimes(1);
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(note).toBe('Opening\nFinding');
    expect(h.app.vault.modify).toHaveBeenCalledTimes(2);
  });

  it('includes the opening text when a file-bound snippet completes automatically', async () => {
    const h = harness(graph([
      { ...base, id: 'start', kind: 'start' },
      { ...base, id: 'opening', kind: 'text-block', content: 'Opening' },
      { ...base, id: 'snippet', kind: 'snippet', radiprotocol_snippetPath: 'report.md' },
    ], [
      { id: 'start-opening', fromNodeId: 'start', toNodeId: 'opening' },
      { id: 'opening-snippet', fromNodeId: 'opening', toNodeId: 'snippet' },
    ]));
    h.plugin.snippetService.resolveSnippet.mockResolvedValue({
      status: 'found', snippet: { kind: 'md', name: 'Report', path: 'report.md', content: 'Snippet' },
    });
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    await flushMicrotasks();
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nOpening\nSnippet');
  });

  it('writes an automatically completed protocol before allowing the completion timer to close it', async () => {
    vi.useFakeTimers();
    const h = harness(graph([
      { ...base, id: 'start', kind: 'start' },
      { ...base, id: 'opening', kind: 'text-block', content: 'Opening' },
      { ...base, id: 'tail', kind: 'text-block', content: 'Tail' },
    ], [
      { id: 'start-opening', fromNodeId: 'start', toNodeId: 'opening' },
      { id: 'opening-tail', fromNodeId: 'opening', toNodeId: 'tail' },
    ]));
    const note = deferred<string>();
    h.app.vault.read.mockImplementation((file: { path: string }) =>
      file.path === h.protocolFile.path ? Promise.resolve('{}') : note.promise);
    try {
      const mounting = h.host.mount(h.root as unknown as HTMLElement);
      await flushMicrotasks();
      expect(h.app.vault.process).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(0);
      expect(h.onRequestClose).not.toHaveBeenCalled();
      note.resolve('Existing.');
      expect(await mounting).toBe(true);
      expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Existing.\nOpening\nTail');
      vi.advanceTimersByTime(0);
      expect(h.onRequestClose).toHaveBeenCalledTimes(1);
    } finally {
      h.host.dispose();
      vi.useRealTimers();
    }
  });

  it('offers clickable Redo after Back returns to an explicit free-text start without rewriting the note', async () => {
    const h = harness(graph([
      { ...base, id: 'start', kind: 'start' },
      { ...base, id: 'entry', kind: 'answer', answerText: 'Entry prompt', freeText: true },
      { ...base, id: 'loop', kind: 'question', questionText: 'Repeat?', loop: true },
      { ...base, id: 'body', kind: 'answer', answerText: 'Body' },
      { ...base, id: 'exit', kind: 'text-block', content: 'End' },
    ], [
      { id: 'start-entry', fromNodeId: 'start', toNodeId: 'entry' },
      { id: 'entry-loop', fromNodeId: 'entry', toNodeId: 'loop' },
      { id: 'loop-body', fromNodeId: 'loop', toNodeId: 'body' },
      { id: 'body-loop', fromNodeId: 'body', toNodeId: 'loop' },
      { id: 'loop-exit', fromNodeId: 'loop', toNodeId: 'exit', isLoopExit: true },
    ]), '{}', false, { startNodeId: 'entry' });
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    expect(h.root.querySelector('.rp-step-redo-btn')).toBeNull();
    const answer = h.root.querySelector('.rp-free-text-answer-textarea')!;
    answer.value = 'Synthetic answer';
    answer.dispatchEvent({ type: 'input' });
    h.root.querySelector('.rp-free-text-answer-submit')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nSynthetic answer');

    // The loop-entry boundary and the submitted answer have separate snapshots.
    for (let i = 0; i < 2; i++) {
      h.root.querySelector('.rp-step-back-btn')!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
    }
    expect(h.root.querySelector('.rp-free-text-answer-prompt')?._text).toBe('Entry prompt');
    expect(h.root.querySelector('.rp-skip-btn')).toBeNull();
    const redo = h.root.querySelector('.rp-step-redo-btn');
    expect(redo).not.toBeNull();
    redo!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.root.querySelector('.rp-loop-picker-list')).not.toBeNull();
    h.root.querySelector('.rp-step-redo-btn')!.dispatchEvent({ type: 'click' });
    expect(h.root.querySelector('.rp-loop-picker-list')).not.toBeNull();
    expect(h.root.querySelector('.rp-step-redo-btn')).toBeNull();
    expect(h.app.vault.modify).toHaveBeenCalledTimes(1);
    h.host.dispose();
  });

  it('writes an append-only accumulator delta to the fixed note through the path mutex', async () => {
    const h = harness(answerGraph(), JSON.stringify({ selfCheckEnabled: true, selfCheckItems: ['Review'] }));
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);

    h.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
    await flushMicrotasks();

    expect(h.withTargetNoteLock).toHaveBeenCalledWith(h.targetNote.path, expect.any(Function));
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nOpening\nFinding');
    expect(h.app.vault.modify.mock.calls[0]?.[0]).toBe(h.targetNote);
    expect(h.root.querySelector('.rp-runner-session-self-check')).not.toBeNull();
  });

  it('checking mount status preserves the rendered controls', async () => {
    const h = harness(answerGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    const answer = h.root.querySelector('.rp-answer-btn');
    expect(h.host.isMounted()).toBe(true);
    expect(h.host.isMounted()).toBe(true);
    expect(h.root.querySelector('.rp-answer-btn')).toBe(answer);
  });

  it('blocks Back while an accepted delta is awaiting note acknowledgement', async () => {
    const h = harness(answerGraph(), JSON.stringify({
      selfCheckEnabled: true,
      selfCheckItems: ['Review'],
    }));
    const pendingRead = deferred<string>();
    h.app.vault.read.mockImplementation((file: { path: string }) =>
      file.path === h.protocolFile.path ? Promise.resolve('{}') : pendingRead.promise);
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);

    const answer = h.root.querySelector('.rp-answer-btn');
    const skip = h.root.querySelector('.rp-skip-btn');
    answer?.dispatchEvent({ type: 'click' });
    answer?.dispatchEvent({ type: 'click' });
    skip?.dispatchEvent({ type: 'click' });
    await flushMicrotasks(2);
    const event = {
      key: 'ArrowLeft', ctrlKey: true, altKey: false, target: null,
      preventDefault: vi.fn(),
    } as unknown as KeyboardEvent;
    expect(h.host.handleKeydown(event)).toBe(false);
    expect(h.root.querySelector('.rp-answer-btn')).toBe(answer);

    pendingRead.resolve('Seed\n');
    await flushMicrotasks();

    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nOpening\nFinding');
    expect(h.root.querySelector('.rp-question-text')).toBeNull();
  });

  it('retains failed output and retries before projecting completion', async () => {
    const h = harness(answerGraph(), JSON.stringify({
      selfCheckEnabled: true,
      selfCheckItems: ['Review'],
    }));
    h.app.vault.read.mockImplementation((file: { path: string }) => {
      if (file.path === h.protocolFile.path) {
        return Promise.resolve(JSON.stringify({
          selfCheckEnabled: true,
          selfCheckItems: ['Review'],
        }));
      }
      return Promise.reject(new Error('write target unavailable'));
    });
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
      h.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
      await flushMicrotasks();

      expect(h.notify).toHaveBeenCalledWith(
        'Не удалось записать результат протокола в связанную заметку.',
      );
      expect(h.app.vault.modify).not.toHaveBeenCalled();
      expect(h.root.querySelector('.rp-runner-session-self-check')).toBeNull();
      const retry = h.root.querySelector('.rp-answer-btn');
      expect(retry?._text).toBe('Повторить сохранение');
      h.app.vault.read.mockResolvedValue('Seed\n');
      retry?.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nOpening\nFinding');
      expect(h.root.querySelector('.rp-runner-session-self-check')).not.toBeNull();
    } finally {
      consoleError.mockRestore();
    }
  });

  it('writes Answer text and automatically traversed downstream text as one delta', async () => {
    const h = harness(answerWithDownstreamTextGraph(), JSON.stringify({
      selfCheckEnabled: true,
      selfCheckItems: ['Review'],
    }));
    h.app.vault.read.mockImplementation((file: { path: string }) =>
      Promise.resolve(file.path === h.protocolFile.path ? '{}' : ''));
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);

    h.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
    await flushMicrotasks();

    expect(h.app.vault.modify).toHaveBeenCalledTimes(1);
    expect(h.app.vault.modify).toHaveBeenCalledWith(h.targetNote, 'Finding\nTail');
  });

  it('writes automatically traversed output produced by Skip through the same delta sink', async () => {
    const h = harness(answerWithDownstreamTextGraph(), JSON.stringify({
      selfCheckEnabled: true,
      selfCheckItems: ['Review'],
    }));
    h.app.vault.read.mockImplementation((file: { path: string }) =>
      Promise.resolve(file.path === h.protocolFile.path ? '{}' : ''));
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);

    h.root.querySelector('.rp-skip-btn')?.dispatchEvent({ type: 'click' });
    await flushMicrotasks();

    expect(h.app.vault.modify).toHaveBeenCalledTimes(1);
    expect(h.app.vault.modify).toHaveBeenCalledWith(h.targetNote, 'Tail');
  });

  it('serializes same-path writes through a real WriteMutex', async () => {
    const raw = JSON.stringify({ selfCheckEnabled: true, selfCheckItems: ['Review'] });
    const first = harness(answerWithDownstreamTextGraph('A'), raw);
    const second = harness(answerWithDownstreamTextGraph('B'), raw);
    const mutex = new WriteMutex();
    first.withTargetNoteLock.mockImplementation((path, operation) =>
      mutex.runExclusive(path, operation));
    second.withTargetNoteLock.mockImplementation((path, operation) =>
      mutex.runExclusive(path, operation));
    expect(await first.host.mount(first.root as unknown as HTMLElement)).toBe(true);
    expect(await second.host.mount(second.root as unknown as HTMLElement)).toBe(true);

    const firstRead = deferred<string>();
    let noteContent = '';
    let targetReads = 0;
    const installVault = (h: Harness): void => {
      h.app.vault.read.mockImplementation((file: { path: string }) => {
        if (file.path === h.protocolFile.path) return Promise.resolve('{}');
        targetReads += 1;
        return targetReads === 1 ? firstRead.promise : Promise.resolve(noteContent);
      });
      h.app.vault.modify.mockImplementation(async (_file: { path: string }, content: string) => {
        noteContent = content;
      });
    };
    installVault(first);
    installVault(second);

    first.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
    second.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(targetReads).toBe(1);

    firstRead.resolve('');
    await flushMicrotasks(12);
    expect(targetReads).toBe(2);
    expect(noteContent).toBe('A\nTail\nB\nTail');
  });

  it.each(['picker', 'file'] as const)('queues opening, static template and downstream text together (%s)', async (source) => {
    const h = harness(graph([
      { ...base, id: 'start', kind: 'start' },
      { ...base, id: 'opening', kind: 'text-block', content: 'Opening' },
      { ...base, id: 'snippet', kind: 'snippet', radiprotocol_snippetSeparator: 'space',
        ...(source === 'file' ? { radiprotocol_snippetPath: 'report.md' } : { subfolderPath: 'Chest' }) },
      { ...base, id: 'tail', kind: 'text-block', content: 'Tail' },
    ], [
      { id: 'start-opening', fromNodeId: 'start', toNodeId: 'opening' },
      { id: 'opening-snippet', fromNodeId: 'opening', toNodeId: 'snippet' },
      { id: 'snippet-tail', fromNodeId: 'snippet', toNodeId: 'tail' },
    ]));
    const snippet = { ...reportTemplate, template: 'Static {{literal}}', placeholders: [] };
    h.plugin.snippetService.load.mockResolvedValue(snippet);
    h.plugin.snippetService.resolveSnippet.mockResolvedValue({ status: 'found', snippet });
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    if (source === 'picker') selectReport();
    await flushMicrotasks();
    expect(getFillModalInstances()).toHaveLength(0);
    expect(h.withTargetNoteLock).toHaveBeenCalledTimes(1);
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nOpening Static {{literal}}\nTail');
    h.host.dispose();
  });

  it('uses the picked template once, ignores its stale result after Back and resolves anew on Redo', async () => {
    const h = harness(snippetGraph(false));
    h.plugin.snippetService.load.mockResolvedValue(reportTemplate);
    const refreshed = { ...reportTemplate, template: 'New: {{value}}' };
    h.plugin.snippetService.resolveSnippet.mockResolvedValue({ status: 'found', snippet: refreshed });
    await h.host.mount(h.root as unknown as HTMLElement);
    selectReport();
    await flushMicrotasks();
    expect(h.plugin.snippetService.load).toHaveBeenCalledExactlyOnceWith(reportTemplate.path);
    expect(h.plugin.snippetService.resolveSnippet).not.toHaveBeenCalled();
    const first = getFillModalInstances()[0]!;
    expect(first.snippet).toBe(reportTemplate);
    expect(getPickerMockInstances()[0]!.unmounted).toBe(true);
    first.__resolve('Stale value');
    h.root.querySelector('.rp-step-back-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(first.closed).toBe(true);
    expect(h.withTargetNoteLock).not.toHaveBeenCalled();
    selectReport(); // Detached picker, same node ID: no new load or loss of Redo.
    await flushMicrotasks();
    expect(h.plugin.snippetService.load).toHaveBeenCalledTimes(1);
    h.root.querySelector('.rp-step-redo-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.plugin.snippetService.resolveSnippet).toHaveBeenCalledExactlyOnceWith(reportTemplate.path);
    const second = getFillModalInstances()[1]!;
    expect(second.snippet).toBe(refreshed);
    second.__resolve('New: accepted');
    await flushMicrotasks();
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nNew: accepted');
    h.host.dispose();
  });

  it('retries a filled snippet from pending output without reopening or rereading it', async () => {
    const h = harness(snippetGraph(false));
    h.plugin.snippetService.load.mockResolvedValue(reportTemplate);
    h.app.vault.process.mockRejectedValueOnce(new Error('Synthetic failure'));
    await h.host.mount(h.root as unknown as HTMLElement);
    selectReport();
    await flushMicrotasks();
    getFillModalInstances()[0]!.__resolve('Value: filled');
    await flushMicrotasks();
    expect(h.host.hasCloseProtection()).toBe(true);
    expect(h.root.querySelector('pre')?.textContent).toBe('Value: filled');
    const retry = h.root.querySelectorAll('.rp-answer-btn').find(el =>
      el.textContent === h.plugin.i18n.t('inlineRunner.retryNoteWrite'))!;
    retry.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nValue: filled');
    expect(getFillModalInstances()).toHaveLength(1);
    expect(h.plugin.snippetService.load).toHaveBeenCalledTimes(1);
    expect(h.plugin.snippetService.resolveSnippet).not.toHaveBeenCalled();
    expect(h.host.hasCloseProtection()).toBe(false);
    h.host.dispose();
  });

  it('keeps the picker usable after a load rejects and ignores late failures from its old render', async () => {
    const h = harness(snippetGraph(false));
    const pending = deferred<never>();
    h.plugin.snippetService.load.mockReturnValueOnce(pending.promise).mockRejectedValueOnce(new Error('Read failed'));
    await h.host.mount(h.root as unknown as HTMLElement);
    selectReport();
    selectReport();
    await flushMicrotasks();
    expect(h.root.querySelector('.rp-empty-state-body')?.textContent).toBe(h.plugin.i18n.t('inlineRunner.snippetLoadFailed'));
    expect(getPickerMockInstances()).toHaveLength(2);
    pending.reject(new Error('Late'));
    await flushMicrotasks();
    expect(getPickerMockInstances()).toHaveLength(2);
    expect(getPickerMockInstances()[1]!.unmounted).toBe(false);
    expect(h.withTargetNoteLock).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it('keeps picker selection on the accumulator path and preserves first-chunk behavior', async () => {
    const h = harness(snippetGraph(false), JSON.stringify({ selfCheckEnabled: true, selfCheckItems: ['Review'] }));
    h.app.vault.read.mockImplementation(async (file: { path: string }) =>
      file.path === h.protocolFile.path ? '{}' : '');
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    const picker = getPickerMockInstances()[0]!;
    const onSelect = picker.options.onSelect as (result: { relativePath: string }) => void;
    h.plugin.snippetService.load.mockResolvedValue({
      kind: 'md', path: 'Snippets/Chest/report.md', name: 'report', content: 'Report',
    });

    onSelect({ relativePath: 'report.md' });
    await flushMicrotasks();

    expect(h.app.vault.modify).toHaveBeenCalledWith(h.targetNote, 'Report');
    expect(picker.unmounted).toBe(true);
  });

  it('renders a recoverable error with Back when snippet resolution rejects', async () => {
    const runtimeGraph = graph([
      { ...base, id: 'start', kind: 'start' },
      { ...base, id: 'question', kind: 'question', questionText: 'Choose' },
      {
        ...base,
        id: 'snippet',
        kind: 'snippet',
        radiprotocol_snippetPath: 'report.md',
      },
    ], [
      { id: 'start-question', fromNodeId: 'start', toNodeId: 'question' },
      { id: 'question-snippet', fromNodeId: 'question', toNodeId: 'snippet' },
    ]);
    const h = harness(runtimeGraph);
    h.plugin.snippetService.resolveSnippet.mockRejectedValue(new Error('vault unavailable'));
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
      h.root.querySelector('.rp-snippet-branch-btn')?.dispatchEvent({ type: 'click' });
      await flushMicrotasks();

      expect(h.root.querySelector('.rp-error-panel')).not.toBeNull();
      expect(h.root.querySelector('.rp-step-back-btn')).not.toBeNull();
      expect(h.app.vault.modify).not.toHaveBeenCalled();
      expect(h.host.isMounted()).toBe(true);
    } finally {
      consoleError.mockRestore();
    }
  });

  it('treats fill cancellation as completeSnippet("") without writing output', async () => {
    const h = harness(snippetGraph(true), JSON.stringify({ selfCheckEnabled: true, selfCheckItems: ['Review'] }));
    h.plugin.snippetService.resolveSnippet.mockResolvedValue({
      status: 'found',
      snippet: {
        kind: 'md-template', path: 'Snippets/report.md', name: 'report',
        template: 'Value: {{value}}', validationError: null,
        placeholders: [{ id: 'value', label: 'Value', type: 'free-text' }],
      },
    });
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    await flushMicrotasks();
    const modal = getFillModalInstances()[0]!;
    expect(h.host.hasOpenChildModal()).toBe(true);

    modal.__resolve(null);
    await flushMicrotasks();

    expect(h.app.vault.modify).not.toHaveBeenCalled();
    expect(h.host.hasOpenChildModal()).toBe(false);
    expect(h.root.querySelector('.rp-runner-session-self-check')).not.toBeNull();
  });
});

describe('RunnerSessionHost completion and stale async suppression', () => {
  it('closes only after timer advancement and cancels a scheduled close on dispose', async () => {
    vi.useFakeTimers();
    try {
      const immediate = harness(answerGraph());
      expect(await immediate.host.mount(immediate.root as unknown as HTMLElement)).toBe(true);
      immediate.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      expect(immediate.onRequestClose).not.toHaveBeenCalled();
      vi.advanceTimersByTime(0);
      expect(immediate.onRequestClose).toHaveBeenCalledTimes(1);

      const canceled = harness(answerGraph());
      expect(await canceled.host.mount(canceled.root as unknown as HTMLElement)).toBe(true);
      canceled.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      expect(canceled.onRequestClose).not.toHaveBeenCalled();
      canceled.host.dispose();
      vi.advanceTimersByTime(0);
      expect(canceled.onRequestClose).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('requests close after the final self-check item', async () => {
    const checked = harness(answerGraph(), JSON.stringify({
      selfCheckEnabled: true,
      selfCheckItems: ['One'],
    }));
    expect(await checked.host.mount(checked.root as unknown as HTMLElement)).toBe(true);
    checked.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    const checkbox = checked.root.querySelector('input[type="checkbox"]')!;
    checkbox.checked = true;
    checkbox.dispatchEvent({ type: 'change' });
    expect(checked.onRequestClose).toHaveBeenCalledTimes(1);
  });

  it('suppresses bootstrap continuation after dispose', async () => {
    const h = harness(answerGraph());
    const pending = deferred<unknown>();
    h.plugin.protocolDocumentStore.read.mockReturnValue(pending.promise);
    const mounting = h.host.mount(h.root as unknown as HTMLElement);

    h.host.dispose();
    pending.resolve({});
    expect(await mounting).toBe(false);

    expect(h.app.vault.read).not.toHaveBeenCalled();
    expect(h.plugin.protocolDocumentParser.parse).not.toHaveBeenCalled();
    expect(h.root.children).toHaveLength(0);
  });

  it('suppresses a target-note modify and follow-up render when disposed during the read', async () => {
    const h = harness(answerGraph(), JSON.stringify({ selfCheckEnabled: true, selfCheckItems: ['Review'] }));
    const pendingRead = deferred<string>();
    h.app.vault.read.mockImplementation((file: { path: string }) => {
      if (file.path === h.protocolFile.path) return Promise.resolve('{}');
      return pendingRead.promise;
    });
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    h.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
    await Promise.resolve();

    h.host.dispose();
    pendingRead.resolve('Seed\n');
    await flushMicrotasks();

    expect(h.app.vault.modify).not.toHaveBeenCalled();
    expect(h.root.children).toHaveLength(0);
  });

  it('suppresses stale snippet resolution after dispose', async () => {
    const h = harness(snippetGraph(true));
    const resolution = deferred<any>();
    h.plugin.snippetService.resolveSnippet.mockReturnValue(resolution.promise);
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    h.host.dispose();
    resolution.resolve({
      status: 'found',
      snippet: {
        kind: 'md-template', path: 'Snippets/report.md', name: 'report',
        template: '{{value}}', validationError: null,
        placeholders: [{ id: 'value', label: 'Value', type: 'free-text' }],
      },
    });
    await flushMicrotasks();

    expect(getFillModalInstances()).toHaveLength(0);
    expect(h.app.vault.modify).not.toHaveBeenCalled();
  });

  it('suppresses a pending picker load after dispose', async () => {
    const h = harness(snippetGraph(false));
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    const picker = getPickerMockInstances()[0]!;
    const load = deferred<any>();
    h.plugin.snippetService.load.mockReturnValue(load.promise);

    (picker.options.onSelect as (result: { relativePath: string }) => void)({
      relativePath: 'report.md',
    });
    await flushMicrotasks(2);
    h.host.dispose();
    load.resolve({
      kind: 'md', path: 'Snippets/Chest/report.md', name: 'report', content: 'Late',
    });
    await flushMicrotasks();

    expect(picker.unmounted).toBe(true);
    expect(h.app.vault.modify).not.toHaveBeenCalled();
    expect(h.root.children).toHaveLength(0);
  });

  it('invalidates sibling picker loads when one missing result replaces the picker with an error', async () => {
    const h = harness(snippetGraph(false));
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    const picker = getPickerMockInstances()[0]!;
    const firstLoad = deferred<any>();
    const secondLoad = deferred<any>();
    h.plugin.snippetService.load
      .mockReturnValueOnce(firstLoad.promise)
      .mockReturnValueOnce(secondLoad.promise);
    const onSelect = picker.options.onSelect as (result: { relativePath: string }) => void;

    onSelect({ relativePath: 'missing.md' });
    onSelect({ relativePath: 'late.md' });
    firstLoad.resolve(null);
    await flushMicrotasks();
    expect(picker.unmounted).toBe(true);
    expect(getPickerMockInstances()).toHaveLength(2);
    expect(h.root.querySelector('.rp-stp-runner-session-host')).not.toBeNull();
    expect(h.root.querySelector('.rp-empty-state-body')).not.toBeNull();

    secondLoad.resolve({
      kind: 'md', path: 'Snippets/Chest/late.md', name: 'late', content: 'Late',
    });
    await flushMicrotasks();

    expect(h.app.vault.modify).not.toHaveBeenCalled();
  });

  it('closes an opened fill modal on dispose and suppresses its late result', async () => {
    const h = harness(snippetGraph(true));
    h.plugin.snippetService.resolveSnippet.mockResolvedValue({
      status: 'found',
      snippet: {
        kind: 'md-template', path: 'Snippets/report.md', name: 'report',
        template: '{{value}}', validationError: null,
        placeholders: [{ id: 'value', label: 'Value', type: 'free-text' }],
      },
    });
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    await flushMicrotasks();
    const modal = getFillModalInstances()[0]!;
    expect(modal.opened).toBe(true);

    h.host.dispose();
    modal.__resolve('Late value');
    await flushMicrotasks();

    expect(modal.closed).toBe(true);
    expect(h.app.vault.modify).not.toHaveBeenCalled();
    expect(h.root.children).toHaveLength(0);
  });

  it('ignores unrelated deletion, but matching deletion invalidates writes and removes listener', async () => {
    const h = harness(answerGraph(), JSON.stringify({
      selfCheckEnabled: true,
      selfCheckItems: ['Review'],
    }));
    const pendingRead = deferred<string>();
    h.app.vault.read.mockImplementation((file: { path: string }) =>
      file.path === h.protocolFile.path ? Promise.resolve('{}') : pendingRead.promise);
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    expect(h.app._vaultHandlerCount('delete')).toBe(1);

    h.root.querySelector('.rp-answer-btn')?.dispatchEvent({ type: 'click' });
    await flushMicrotasks(2);
    h.app._emitVault('delete', new (TFile as any)('notes/unrelated.md'));
    expect(h.host.isMounted()).toBe(true);
    expect(h.onRequestClose).not.toHaveBeenCalled();
    expect(h.app._vaultHandlerCount('delete')).toBe(1);

    h.app._emitVault('delete', h.targetNote);
    expect(h.host.isMounted()).toBe(false);
    expect(h.onRequestClose).toHaveBeenCalledTimes(1);
    expect(h.app._vaultHandlerCount('delete')).toBe(0);
    expect(h.app.vault.offref).toHaveBeenCalledTimes(1);

    pendingRead.resolve('Seed\n');
    await flushMicrotasks();
    expect(h.app.vault.modify).not.toHaveBeenCalled();
  });
});

describe('RunnerSessionHost output after a textless loop exit', () => {
  it.each([
    { setting: 'newline', override: undefined, seed: 'Existing.', expected: 'Existing.\nFinding.' },
    { setting: 'space', override: undefined, seed: 'Existing.', expected: 'Existing. Finding.' },
    { setting: 'newline', override: 'space', seed: 'Existing.', expected: 'Existing. Finding.' },
    { setting: 'space', override: 'newline', seed: 'Existing.', expected: 'Existing.\nFinding.' },
    { setting: 'newline', override: undefined, seed: 'Existing.\n', expected: 'Existing.\nFinding.' },
    { setting: 'space', override: undefined, seed: 'Existing. ', expected: 'Existing. Finding.' },
    { setting: 'space', override: undefined, seed: 'Existing.\n', expected: 'Existing.\nFinding.' },
    { setting: 'newline', override: undefined, seed: '', expected: 'Finding.' },
  ] as const)('uses $setting (node override: $override) with note $seed', async ({
    setting, override, seed, expected,
  }) => {
    const runtimeGraph = graph([
      { ...base, id: 'start', kind: 'start' },
      { ...base, id: 'loop', kind: 'question', questionText: 'Repeat?', loop: true },
      { ...base, id: 'body', kind: 'answer', answerText: 'Loop text' },
      { ...base, id: 'question', kind: 'question', questionText: 'Next question?' },
      { ...base, id: 'answer', kind: 'answer', answerText: 'Finding.', radiprotocol_separator: override },
    ], [
      { id: 'start-loop', fromNodeId: 'start', toNodeId: 'loop' },
      { id: 'loop-body', fromNodeId: 'loop', toNodeId: 'body' },
      { id: 'body-loop', fromNodeId: 'body', toNodeId: 'loop' },
      { id: 'loop-exit', fromNodeId: 'loop', toNodeId: 'question', label: 'Continue', isLoopExit: true },
      { id: 'question-answer', fromNodeId: 'question', toNodeId: 'answer' },
    ]);
    const h = harness(runtimeGraph, '{}', false, { getTextSeparator: () => setting });
    h.app.vault.read.mockImplementation(async (file: { path: string }) =>
      file.path === h.protocolFile.path ? '{}' : seed);
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    h.root.querySelector('.rp-loop-exit-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.app.vault.process).not.toHaveBeenCalled();
    expect(h.withTargetNoteLock).not.toHaveBeenCalled();
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, expected);
    h.host.dispose();
  });
});

describe('RunnerSessionHost free-text drafts and submission', () => {
  it('retains independent Answer-ID drafts across destructive rerenders', async () => {
    const h = harness(freeTextDraftGraph());
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    let textareas = h.root.querySelectorAll('.rp-free-text-answer-textarea');
    expect(textareas).toHaveLength(2);

    textareas[0]!.value = 'first draft';
    textareas[0]!.dispatchEvent({ type: 'input' });
    textareas[1]!.value = 'second draft';
    textareas[1]!.dispatchEvent({ type: 'input' });

    (h.host as any).render();
    textareas = h.root.querySelectorAll('.rp-free-text-answer-textarea');
    expect(textareas.map((textarea) => textarea.value)).toEqual([
      'first draft',
      'second draft',
    ]);

    textareas[1]!.value = '   ';
    textareas[1]!.dispatchEvent({ type: 'input' });
    h.root.querySelectorAll('.rp-free-text-answer-submit')[1]!
      .dispatchEvent({ type: 'click' });

    textareas = h.root.querySelectorAll('.rp-free-text-answer-textarea');
    expect(textareas.map((textarea) => textarea.value)).toEqual([
      'first draft',
      '   ',
    ]);
    expect(h.root.querySelector('.rp-free-text-answer-error')).not.toBeNull();
    expect(h.app.vault.modify).not.toHaveBeenCalled();
  });

  it('forwards exact whitespace through the actual runner and writes submitted plus downstream output', async () => {
    const raw = JSON.stringify({
      selfCheckEnabled: true,
      selfCheckItems: ['Review'],
    });
    const h = harness(freeTextWithDownstreamGraph(), raw);
    h.app.vault.read.mockImplementation((file: { path: string }) =>
      Promise.resolve(file.path === h.protocolFile.path ? raw : ''));
    const chooseAnswer = vi.spyOn(ProtocolRunner.prototype, 'chooseAnswer');
    try {
      expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
      const textarea = h.root.querySelector('.rp-free-text-answer-textarea')!;
      textarea.value = '  custom\nvalue  ';
      textarea.dispatchEvent({ type: 'input' });
      h.root.querySelector('.rp-free-text-answer-submit')!
        .dispatchEvent({ type: 'click' });
      await flushMicrotasks();

      expect(chooseAnswer).toHaveBeenCalledWith('free', '  custom\nvalue  ');
      expect(h.app.vault.modify).toHaveBeenCalledTimes(1);
      expect(h.app.vault.modify).toHaveBeenCalledWith(
        h.targetNote,
        '  custom\nvalue  \nTail',
      );
      expect(h.root.querySelector('.rp-runner-session-self-check')).not.toBeNull();
    } finally {
      chooseAnswer.mockRestore();
    }
  });

  it('preserves an authored leading separator on the first free-text chunk', async () => {
    const h = harness(freeTextWithDownstreamGraph(), JSON.stringify({
      selfCheckEnabled: true,
      selfCheckItems: ['Review'],
    }));
    h.app.vault.read.mockImplementation((file: { path: string }) =>
      Promise.resolve(file.path === h.protocolFile.path ? '{}' : 'Existing\n'));
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);

    const textarea = h.root.querySelector('.rp-free-text-answer-textarea')!;
    textarea.value = '\nleading';
    textarea.dispatchEvent({ type: 'input' });
    h.root.querySelector('.rp-free-text-answer-submit')!
      .dispatchEvent({ type: 'click' });
    await flushMicrotasks();

    expect(h.app.vault.modify).toHaveBeenCalledWith(
      h.targetNote,
      'Existing\n\nleading\nTail',
    );
  });

  it('uses the first emitting node’s separator when one action produces several chunks', async () => {
    const h = harness(freeTextWithDownstreamGraph());
    h.app.vault.read.mockImplementation(async (file: { path: string }) =>
      file.path === h.protocolFile.path ? '{}' : 'Existing.');
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    const textarea = h.root.querySelector('.rp-free-text-answer-textarea')!;
    textarea.value = 'Custom text';
    textarea.dispatchEvent({ type: 'input' });
    h.root.querySelector('.rp-free-text-answer-submit')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Existing. Custom text\nTail');
    h.host.dispose();
  });

  it('rejects blank text without runner state/history, lock, note-read, or note-write mutation', async () => {
    const h = harness(freeTextMixedGraph());
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    const runner = (h.host as any).runner as ProtocolRunner;
    const stateBefore = runner.getState();
    const historyBefore = runner.getSerializableState();

    h.root.querySelector('.rp-free-text-answer-submit')!
      .dispatchEvent({ type: 'click' });

    expect(runner.getState()).toEqual(stateBefore);
    expect(runner.getSerializableState()).toEqual(historyBefore);
    expect(h.withTargetNoteLock).not.toHaveBeenCalled();
    expect(h.app.vault.read.mock.calls.filter(
      ([file]) => (file as { path: string }).path === h.targetNote.path,
    )).toHaveLength(0);
    expect(h.app.vault.modify).not.toHaveBeenCalled();
  });

  it('renders a localized mixed-question alert, restores focus, and clears error state on exact input', async () => {
    vi.useFakeTimers();
    try {
      const h = harness(freeTextMixedGraph());
      expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
      expect(h.root.querySelector('.rp-free-text-answer-textarea')!.focusCount).toBe(0);

      h.root.querySelector('.rp-free-text-answer-submit')!
        .dispatchEvent({ type: 'click' });
      const rejectedTextarea = h.root.querySelector('.rp-free-text-answer-textarea')!;
      const alert = h.root.querySelector('.rp-free-text-answer-error')!;
      expect(alert._text).toBe('Введите текст перед отправкой.');
      expect(alert.getAttribute('role')).toBe('alert');
      expect(rejectedTextarea.getAttribute('aria-invalid')).toBe('true');

      vi.advanceTimersByTime(0);
      expect(rejectedTextarea.focusCount).toBe(1);

      rejectedTextarea.value = '  сохранено точно  ';
      rejectedTextarea.dispatchEvent({ type: 'input' });
      expect(rejectedTextarea.getAttribute('aria-invalid')).toBeNull();
      expect(h.root.querySelector('.rp-free-text-answer-error')).toBeNull();

      (h.host as any).render();
      const rerenderedTextarea = h.root.querySelector('.rp-free-text-answer-textarea')!;
      expect(rerenderedTextarea.value).toBe('  сохранено точно  ');
      vi.advanceTimersByTime(0);
      expect(rerenderedTextarea.focusCount).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([
    ['question', freeTextWithDownstreamGraph, undefined],
    ['explicit Answer start', freeTextWithDownstreamGraph, 'free'],
    ['loop', freeTextLoopGraph, undefined],
  ] as const)('restores focus after a blank submission (%s), even after prior input', async (_, makeGraph, startNodeId) => {
    vi.useFakeTimers();
    const h = harness(makeGraph(), '{}', false, { startNodeId });
    try {
      await h.host.mount(h.root as unknown as HTMLElement);
      vi.runAllTimers();
      const field = h.root.querySelector('.rp-free-text-answer-textarea')!;
      field.value = '  \n';
      field.dispatchEvent({ type: 'input' });
      h.root.querySelector('.rp-free-text-answer-submit')!.dispatchEvent({ type: 'click' });
      const rejected = h.root.querySelector('.rp-free-text-answer-textarea')!;
      expect(rejected.value).toBe('  \n');
      expect(rejected.getAttribute('aria-invalid')).toBe('true');
      expect(h.host.hasCloseProtection()).toBe(false);
      expect(h.withTargetNoteLock).not.toHaveBeenCalled();
      vi.runAllTimers();
      expect(rejected.focusCount).toBe(1);
    } finally { h.host.dispose(); vi.useRealTimers(); }
  });

  it('transfers pending validation focus to the replacement field exactly once', async () => {
    vi.useFakeTimers();
    const h = harness(freeTextDraftGraph());
    try {
      await h.host.mount(h.root as unknown as HTMLElement);
      h.root.querySelectorAll('.rp-free-text-answer-submit')[1]!.dispatchEvent({ type: 'click' });
      const detached = h.root.querySelectorAll('.rp-free-text-answer-textarea')[1]!;
      (h.host as any).render();
      vi.runAllTimers();
      expect(detached.focusCount).toBe(0);
      expect(h.root.querySelectorAll('.rp-free-text-answer-textarea').map(el => el.focusCount)).toEqual([0, 1]);
      (h.host as any).render();
      vi.runAllTimers();
      expect(h.root.querySelectorAll('.rp-free-text-answer-textarea').map(el => el.focusCount)).toEqual([0, 0]);
    } finally { h.host.dispose(); vi.useRealTimers(); }
  });

  it('cancels pending error focus on input without losing resize or another draft', async () => {
    vi.useFakeTimers();
    const h = harness(freeTextDraftGraph());
    try {
      await h.host.mount(h.root as unknown as HTMLElement);
      const detached = h.root.querySelectorAll('.rp-free-text-answer-textarea');
      h.root.querySelectorAll('.rp-free-text-answer-submit')[1]!.dispatchEvent({ type: 'click' });
      const [first, second] = h.root.querySelectorAll('.rp-free-text-answer-textarea');
      first!.value = 'Alternative';
      first!.dispatchEvent({ type: 'input' });
      vi.runAllTimers();
      expect(detached.map(field => field.style.height)).toEqual([undefined, undefined]);
      expect(second!.style.height).toBe(`${second!.scrollHeight}px`);
      expect(second!.focusCount).toBe(0);
      expect(second!.getAttribute('aria-invalid')).toBe('true');
      second!.value = 'Accepted';
      second!.dispatchEvent({ type: 'input' });
      h.root.querySelectorAll('.rp-free-text-answer-submit')[1]!.dispatchEvent({ type: 'click' });
      await flushMicrotasks();
      expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nAccepted');
      expect(h.host.hasCloseProtection()).toBe(true);
    } finally { h.host.dispose(); vi.useRealTimers(); }
  });

  it('ignores input and submission events from controls detached by disposal', async () => {
    const h = harness(freeTextMixedGraph());
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    const textarea = h.root.querySelector('.rp-free-text-answer-textarea')!;
    const submit = h.root.querySelector('.rp-free-text-answer-submit')!;
    const runner = (h.host as any).runner as ProtocolRunner;
    const stateBefore = runner.getState();

    h.host.dispose();
    textarea.value = 'late detached value';
    textarea.dispatchEvent({ type: 'input' });
    submit.dispatchEvent({ type: 'click' });
    await flushMicrotasks();

    expect(h.host.hasCloseProtection()).toBe(false);
    expect(runner.getState()).toEqual(stateBefore);
    expect(h.withTargetNoteLock).not.toHaveBeenCalled();
    expect(h.app.vault.modify).not.toHaveBeenCalled();
    await h.host.mount(h.root as unknown as HTMLElement);
    expect(h.root.querySelector('.rp-free-text-answer-textarea')?.value).toBe('');
    expect(h.root.querySelector('.rp-free-text-answer-error')).toBeNull();
    h.host.dispose();
  });

  it('applies sole-answer focus only on the initial projection, not every rerender', async () => {
    vi.useFakeTimers();
    try {
      const sole = graph([
        { ...base, id: 'start', kind: 'start' },
        { ...base, id: 'question', kind: 'question', questionText: 'Describe' },
        {
          ...base,
          id: 'free',
          kind: 'answer',
          answerText: 'Free-text prompt',
          freeText: true,
        },
      ], [
        { id: 'start-question', fromNodeId: 'start', toNodeId: 'question' },
        { id: 'question-free', fromNodeId: 'question', toNodeId: 'free' },
      ]);
      const h = harness(sole);
      expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
      const initialTextarea = h.root.querySelector('.rp-free-text-answer-textarea')!;

      vi.advanceTimersByTime(0);
      expect(initialTextarea.focusCount).toBe(1);

      (h.host as any).render();
      const rerenderedTextarea = h.root.querySelector('.rp-free-text-answer-textarea')!;
      vi.advanceTimersByTime(0);
      expect(rerenderedTextarea.focusCount).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels a deferred sole-answer focus when the session is disposed', async () => {
    vi.useFakeTimers();
    try {
      const sole = graph([
        { ...base, id: 'start', kind: 'start' },
        { ...base, id: 'question', kind: 'question', questionText: 'Describe' },
        {
          ...base,
          id: 'free',
          kind: 'answer',
          answerText: 'Free-text prompt',
          freeText: true,
        },
      ], [
        { id: 'start-question', fromNodeId: 'start', toNodeId: 'question' },
        { id: 'question-free', fromNodeId: 'question', toNodeId: 'free' },
      ]);
      const h = harness(sole);
      expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
      const textarea = h.root.querySelector('.rp-free-text-answer-textarea')!;

      h.host.dispose();
      vi.advanceTimersByTime(0);

      expect(textarea.focusCount).toBe(0);
      expect(h.root.contains(textarea)).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});

function freeTextLoopGraph(): ProtocolGraph {
  return graph([
    { ...base, id: 'start', kind: 'start' },
    { ...base, id: 'loop', kind: 'question', questionText: 'Repeat?', loop: true },
    {
      ...base,
      id: 'free',
      kind: 'answer',
      answerText: 'Describe finding',
      freeText: true,
      radiprotocol_separator: 'space',
    },
    { ...base, id: 'end', kind: 'text-block', content: 'End' },
  ], [
    { id: 'start-loop', fromNodeId: 'start', toNodeId: 'loop' },
    { id: 'loop-free', fromNodeId: 'loop', toNodeId: 'free' },
    { id: 'free-loop', fromNodeId: 'free', toNodeId: 'loop' },
    { id: 'loop-exit', fromNodeId: 'loop', toNodeId: 'end', label: 'Finish', isLoopExit: true },
  ]);
}

describe('RunnerSessionHost free-text Answer as a direct loop branch target', () => {
  it('renders the free-text row inside the loop picker and writes the submitted text to the bound note', async () => {
    const h = harness(freeTextLoopGraph());
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);

    // Loop picker with a free-text body branch: no dead body button, real row.
    expect(h.root.querySelectorAll('.rp-loop-body-btn')).toHaveLength(0);
    expect(h.root.querySelectorAll('.rp-loop-exit-btn')).toHaveLength(1);
    const textarea = h.root.querySelector('.rp-free-text-answer-textarea')!;
    expect(h.root.querySelector('.rp-free-text-answer-prompt')?._text).toBe('Describe finding');

    textarea.value = 'custom finding';
    textarea.dispatchEvent({ type: 'input' });
    h.root.querySelector('.rp-free-text-answer-submit')!
      .dispatchEvent({ type: 'click' });
    await flushMicrotasks();

    expect(h.app.vault.modify).toHaveBeenCalledTimes(1);
    expect(h.app.vault.modify).toHaveBeenCalledWith(h.targetNote, 'Seed\ncustom finding');
    // Back-edge re-entry returns to the picker; the draft was consumed.
    expect(h.root.querySelector('.rp-loop-exit-btn')).not.toBeNull();
    expect(h.root.querySelector('.rp-free-text-answer-textarea')?.value).toBe('');
  });

  it('retries an accepted loop answer from the output queue without restoring its draft', async () => {
    const h = harness(freeTextLoopGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    h.app.vault.process.mockRejectedValueOnce(new Error('Synthetic failure'));
    const field = h.root.querySelector('.rp-free-text-answer-textarea')!;
    field.value = 'Queued answer';
    field.dispatchEvent({ type: 'input' });
    h.root.querySelector('.rp-free-text-answer-submit')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.host.hasCloseProtection()).toBe(true);
    expect(h.root.querySelector('pre')?.textContent).toBe('Queued answer');
    const retry = h.root.querySelectorAll('.rp-answer-btn').find(el =>
      el.textContent === h.plugin.i18n.t('inlineRunner.retryNoteWrite'))!;
    retry.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nQueued answer');
    expect(h.root.querySelector('.rp-free-text-answer-textarea')?.value).toBe('');
    expect(h.host.hasCloseProtection()).toBe(false);
    h.host.dispose();
  });

  it('rejects blank loop free-text without runner mutation, lock, read, or write', async () => {
    const h = harness(freeTextLoopGraph());
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    const runner = (h.host as any).runner as ProtocolRunner;
    const stateBefore = runner.getState();
    const historyBefore = runner.getSerializableState();

    h.root.querySelector('.rp-free-text-answer-submit')!
      .dispatchEvent({ type: 'click' });
    await flushMicrotasks();

    const alert = h.root.querySelector('.rp-free-text-answer-error')!;
    expect(alert._text).toBe('Введите текст перед отправкой.');
    expect(alert.getAttribute('role')).toBe('alert');
    expect(h.root.querySelector('.rp-free-text-answer-textarea')!
      .getAttribute('aria-invalid')).toBe('true');
    expect(runner.getState()).toEqual(stateBefore);
    expect(runner.getSerializableState()).toEqual(historyBefore);
    expect(h.withTargetNoteLock).not.toHaveBeenCalled();
    expect(h.app.vault.modify).not.toHaveBeenCalled();
  });

  it('retains the loop free-text draft across a destructive rerender and clears it after acceptance', async () => {
    const h = harness(freeTextLoopGraph());
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);

    const textarea = h.root.querySelector('.rp-free-text-answer-textarea')!;
    textarea.value = 'kept draft';
    textarea.dispatchEvent({ type: 'input' });

    (h.host as any).render();
    expect(h.root.querySelector('.rp-free-text-answer-textarea')?.value).toBe('kept draft');

    h.root.querySelector('.rp-free-text-answer-submit')!
      .dispatchEvent({ type: 'click' });
    await flushMicrotasks();

    expect(h.app.vault.modify).toHaveBeenCalledTimes(1);
    expect(h.root.querySelector('.rp-free-text-answer-textarea')?.value).toBe('');
  });
});

describe('RunnerSessionHost keyboard model', () => {
  function keyboard(
    init: { code?: string; key?: string; ctrlKey?: boolean; altKey?: boolean; target?: unknown },
  ): { event: KeyboardEvent; preventDefault: ReturnType<typeof vi.fn> } {
    const preventDefault = vi.fn();
    const event = {
      code: init.code,
      key: init.key,
      ctrlKey: init.ctrlKey ?? false,
      altKey: init.altKey ?? false,
      metaKey: false,
      shiftKey: false,
      isComposing: false,
      target: init.target ?? null,
      preventDefault,
    } as unknown as KeyboardEvent;
    return { event, preventDefault };
  }

  function twoOptionGraph(): ProtocolGraph {
    return graph([
      { ...base, id: 'start', kind: 'start' },
      { ...base, id: 'question', kind: 'question', questionText: 'First?' },
      { ...base, id: 'a1', kind: 'answer', answerText: 'A1' },
      { ...base, id: 'a2', kind: 'answer', answerText: 'A2' },
      { ...base, id: 'next', kind: 'question', questionText: 'Second?' },
      { ...base, id: 'a3', kind: 'answer', answerText: 'A3' },
    ], [
      { id: 'start-question', fromNodeId: 'start', toNodeId: 'question' },
      { id: 'q-a1', fromNodeId: 'question', toNodeId: 'a1' },
      { id: 'q-a2', fromNodeId: 'question', toNodeId: 'a2' },
      { id: 'a1-next', fromNodeId: 'a1', toNodeId: 'next' },
      { id: 'a2-next', fromNodeId: 'a2', toNodeId: 'next' },
      { id: 'next-a3', fromNodeId: 'next', toNodeId: 'a3' },
    ]);
  }

  function optionKeys(root: MockEl): string[] {
    return root.querySelectorAll('.rp-answer-btn')
      .map((el) => el.getAttribute('data-rp-key') ?? '');
  }

  it('numbers the rendered options and dispatches the Nth digit', async () => {
    const h = harness(twoOptionGraph());
    expect(await h.host.mount(h.root as unknown as HTMLElement)).toBe(true);
    expect(h.root.querySelector('.rp-question-text')?._text).toBe('First?');
    expect(optionKeys(h.root)).toEqual(['1', '2']);
    expect(h.root.querySelector('.rp-answer-btn')?.getAttribute('aria-keyshortcuts')).toBe('1');

    const { event, preventDefault } = keyboard({ code: 'Digit2', key: '2' });
    expect(h.host.handleKeydown(event)).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    await flushMicrotasks();

    expect(h.app.vault.modify).toHaveBeenCalledWith(h.targetNote, 'Seed\nA2');
    expect(h.root.querySelector('.rp-question-text')?._text).toBe('Second?');
    h.host.dispose();
  });

  it('limits badges, accessible shortcuts and the hint range to the first nine choices', async () => {
    const answers = Array.from({ length: 10 }, (_, index) => ({
      ...base, id: `a${index}`, kind: 'answer' as const, answerText: `Option ${index}`,
    }));
    const h = harness(graph([
      { ...base, id: 'start', kind: 'start' },
      { ...base, id: 'q', kind: 'question', questionText: 'Choose' },
      ...answers,
    ], [
      { id: 'start-q', fromNodeId: 'start', toNodeId: 'q' },
      ...answers.map(({ id }) => ({ id: `q-${id}`, fromNodeId: 'q', toNodeId: id })),
    ]));
    await h.host.mount(h.root as unknown as HTMLElement);
    expect(optionKeys(h.root)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '']);
    expect(h.root.querySelectorAll('.rp-answer-btn')[9]?.getAttribute('aria-keyshortcuts')).toBeNull();
    expect(h.root.querySelector('.rp-runner-key-hint-key')?._text).toBe('1–9');
    h.host.dispose();
  });

  it('keeps loop shortcuts in authored order and ignores the old field after re-entry', async () => {
    const runtimeGraph = freeTextLoopGraph();
    const loop = runtimeGraph.nodes.get('loop');
    if (loop?.kind !== 'question') throw new Error('Missing loop fixture');
    loop.optionOrder = ['loop-exit', 'loop-free'];
    const h = harness(runtimeGraph);
    await h.host.mount(h.root as unknown as HTMLElement);
    const field = h.root.querySelector('.rp-free-text-answer-textarea')!;
    const oldSubmit = h.root.querySelector('.rp-free-text-answer-submit')!;
    expect(h.root.querySelector('.rp-loop-exit-btn')?.getAttribute('data-rp-key')).toBe('1');
    expect(h.root.querySelector('.rp-free-text-answer')?.getAttribute('data-rp-key')).toBe('2');
    expect(field.getAttribute('aria-keyshortcuts')).toBe('2');
    expect(hintKeys(h.root)).toEqual(['1–2', 'Z', 'F', 'H', 'Esc']);
    expect(h.host.handleKeydown(keyboard({ code: 'Digit2' }).event)).toBe(true);
    expect(field.focusCount).toBe(1);
    field.value = 'Loop input';
    field.dispatchEvent({ type: 'input' });
    const confirm = keyboard({ code: 'Space', ctrlKey: true, target: field });
    expect(h.host.handleKeydown(confirm.event)).toBe(true);
    await flushMicrotasks();
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.targetNote, 'Seed\nLoop input');

    field.value = 'Detached';
    field.dispatchEvent({ type: 'input' });
    oldSubmit.dispatchEvent({ type: 'click' });
    expect(h.host.handleKeydown(confirm.event)).toBe(false);
    await flushMicrotasks();
    expect(h.host.hasCloseProtection()).toBe(false);
    expect(h.app.vault.modify).toHaveBeenCalledTimes(1);
    expect(h.root.querySelector('.rp-free-text-answer-textarea')?.value).toBe('');
    h.host.dispose();
  });

  it('ignores digits beyond the option count without preventing default', async () => {
    const h = harness(twoOptionGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    const { event, preventDefault } = keyboard({ code: 'Digit9', key: '9' });
    expect(h.host.handleKeydown(event)).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(h.app.vault.modify).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it('focuses a free-text option instead of submitting it', async () => {
    const h = harness(freeTextMixedGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    const { event } = keyboard({ code: 'Digit1', key: '1' });
    expect(h.host.handleKeydown(event)).toBe(true);

    expect(h.root.querySelector('.rp-free-text-answer-textarea')?.focusCount).toBe(1);
    expect(h.app.vault.modify).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it('submits the free-text field that owns the event target on Ctrl+Space', async () => {
    const h = harness(freeTextMixedGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    const textarea = h.root.querySelector('.rp-free-text-answer-textarea')!;
    textarea.value = 'typed answer';
    textarea.dispatchEvent({ type: 'input' });

    const { event, preventDefault } = keyboard({
      code: 'Space',
      key: ' ',
      ctrlKey: true,
      target: textarea,
    });
    expect(h.host.handleKeydown(event)).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    await flushMicrotasks();

    expect(h.app.vault.modify).toHaveBeenCalledTimes(1);
    expect(h.app.vault.modify).toHaveBeenCalledWith(h.targetNote, 'Seed\ntyped answer');
    h.host.dispose();
  });

  it('keeps Ctrl+Space inert when the target is not a free-text field', async () => {
    const h = harness(freeTextMixedGraph());
    await h.host.mount(h.root as unknown as HTMLElement);

    const { event, preventDefault } = keyboard({
      code: 'Space',
      key: ' ',
      ctrlKey: true,
      target: h.root,
    });
    expect(h.host.handleKeydown(event)).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(h.app.vault.modify).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it('navigates with Z, X, and Backspace, including a Russian-layout event', async () => {
    const h = harness(twoOptionGraph());
    await h.host.mount(h.root as unknown as HTMLElement);

    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(h.root.querySelector('.rp-question-text')?._text).toBe('Second?');

    expect(h.host.handleKeydown(keyboard({ code: 'KeyZ', key: 'я' }).event)).toBe(true);
    expect(h.root.querySelector('.rp-question-text')?._text).toBe('First?');
    await flushMicrotasks(1);

    expect(h.host.handleKeydown(keyboard({ code: 'KeyX', key: 'ч' }).event)).toBe(true);
    expect(h.root.querySelector('.rp-question-text')?._text).toBe('Second?');
    await flushMicrotasks(1);

    expect(h.host.handleKeydown(keyboard({ code: 'Backspace', key: 'Backspace' }).event)).toBe(true);
    expect(h.root.querySelector('.rp-question-text')?._text).toBe('First?');
    h.host.dispose();
  });

  it('keeps every key inert after disposal', async () => {
    const h = harness(twoOptionGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    h.host.dispose();
    const { event, preventDefault } = keyboard({ code: 'KeyZ', key: 'z' });
    expect(h.host.handleKeydown(event)).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('never intercepts keys typed inside a field', async () => {
    const h = harness(freeTextMixedGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    const { event, preventDefault } = keyboard({
      code: 'KeyZ',
      key: 'z',
      target: { tagName: 'TEXTAREA' },
    });
    expect(h.host.handleKeydown(event)).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it('toggles the hint row with H and lists only available actions', async () => {
    const h = harness(twoOptionGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    const hints = h.root.querySelector('.rp-runner-key-hints')!;
    const hintLabels = (): string[] =>
      hints.querySelectorAll('.rp-runner-key-hint-label').map((el) => el._text);
    expect(hints.hasClass('is-hidden')).toBe(false);
    // A fresh session has nothing to undo, so Back/Redo are absent.
    expect(hintLabels()).toContain('Выбор');
    expect(hintLabels()).toContain('Пропуск');
    expect(hintLabels()).toContain('Закрыть');
    expect(hintLabels()).not.toContain('Назад');

    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    expect(hintLabels()).toContain('Назад');
    expect(hintLabels()).not.toContain('Вперёд');

    expect(h.host.handleKeydown(keyboard({ code: 'KeyH', key: 'h' }).event)).toBe(true);
    expect(hints.hasClass('is-hidden')).toBe(true);
    expect(hints.children).toHaveLength(0);
    expect(optionKeys(h.root)).toEqual(['1']);

    expect(h.host.handleKeydown(keyboard({ code: 'KeyH', key: 'h' }).event)).toBe(true);
    expect(hints.hasClass('is-hidden')).toBe(false);
    expect(hintKeys(h.root)).toEqual(['1', 'Z', 'S', 'H', 'Esc']);
    h.host.dispose();
  });

  it('starts with the hint row hidden when the setting is off, and H still reveals it', async () => {
    const h = harness(twoOptionGraph(), '{}', false, { keyHintsVisibleByDefault: false });
    await h.host.mount(h.root as unknown as HTMLElement);
    const hints = h.root.querySelector('.rp-runner-key-hints')!;

    expect(hints.hasClass('is-hidden')).toBe(true);
    expect(h.host.handleKeydown(keyboard({ code: 'KeyH', key: 'h' }).event)).toBe(true);
    expect(hints.hasClass('is-hidden')).toBe(false);
    h.host.dispose();
  });

  it('keeps hints hidden across draft edits and writes without disabling active shortcuts', async () => {
    const h = harness(twoOptionGraph(), '{}', true);
    await h.host.mount(h.root as unknown as HTMLElement);
    expect(h.host.handleKeydown(keyboard({ code: 'KeyH' }).event)).toBe(true);
    const draft = h.root.querySelector('.rp-runner-draft-input')!;
    draft.value = 'Draft';
    draft.dispatchEvent({ type: 'input' });
    expect(hintKeys(h.root)).toEqual([]);
    expect(h.host.handleKeydown(keyboard({ code: 'Digit1' }).event)).toBe(true);
    expect(h.host.handleKeydown(keyboard({ code: 'KeyH' }).event)).toBe(false);
    await flushMicrotasks();
    expect(hintKeys(h.root)).toEqual([]);
    expect(optionKeys(h.root)).toEqual(['1']);
    expect(h.host.handleKeydown(keyboard({ code: 'KeyH' }).event)).toBe(true);
    expect(hintKeys(h.root)).toEqual(['1', 'Z', 'S', 'C', 'V', 'H', 'Esc']);
    h.host.dispose();
  });

  it('focuses the runner root on mount unless the shell opts out', async () => {
    vi.useFakeTimers();
    try {
      const focused = harness(twoOptionGraph());
      await focused.host.mount(focused.root as unknown as HTMLElement);
      vi.runAllTimers();
      expect(focused.root.focusCount).toBe(1);
      focused.host.dispose();

      const sidebar = harness(twoOptionGraph());
      (sidebar.host as unknown as { options: { autoFocusOnMount?: boolean } }).options.autoFocusOnMount = false;
      await sidebar.host.mount(sidebar.root as unknown as HTMLElement);
      vi.runAllTimers();
      expect(sidebar.root.focusCount).toBe(0);
      sidebar.host.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('restores root focus after a digit action removes the clicked control', async () => {
    vi.useFakeTimers();
    try {
      const h = harness(twoOptionGraph());
      await h.host.mount(h.root as unknown as HTMLElement);
      const before = h.root.focusCount;
      h.host.handleKeydown(keyboard({ code: 'Digit2', key: '2' }).event);
      await flushMicrotasks();
      vi.runAllTimers();
      expect(h.root.focusCount).toBeGreaterThan(before);
      h.host.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('closes through the host on Escape, including the draft confirmation path', async () => {
    const clean = harness(twoOptionGraph());
    await clean.host.mount(clean.root as unknown as HTMLElement);
    expect(clean.host.handleKeydown(keyboard({ code: 'Escape', key: 'Escape' }).event)).toBe(true);
    expect(clean.onRequestClose).toHaveBeenCalledTimes(1);
    clean.host.dispose();

    const dirty = harness(twoOptionGraph(), '{}', true);
    await dirty.host.mount(dirty.root as unknown as HTMLElement);
    const draft = dirty.root.querySelector('.rp-runner-draft')!.querySelector('textarea')!;
    draft.value = 'Keep me';
    draft.dispatchEvent({ type: 'input' });
    expect(dirty.host.handleKeydown(keyboard({ code: 'Escape', key: 'Escape' }).event)).toBe(true);
    expect(confirmations).toHaveLength(1);
    expect(dirty.onRequestClose).not.toHaveBeenCalled();
    dirty.host.dispose();
  });

  it('updates V live without rebuilding the question and suspends shortcuts during insertion', async () => {
    const h = harness(twoOptionGraph(), '{}', true);
    let text = 'Seed';
    const editor = {
      getValue: () => text,
      getCursor: () => ({ line: 0, ch: 4 }),
      posToOffset: () => 4,
      offsetToPos: () => ({ line: 0, ch: 4 }),
      replaceRange: (inserted: string) => { text += inserted; },
      setCursor: () => {},
    };
    h.app.workspace.iterateAllLeaves.mockImplementation((callback: any) => callback({
      view: { file: h.targetNote, editor, getMode: () => 'source', save: async () => {} },
    }));
    await h.host.mount(h.root as unknown as HTMLElement);

    const draft = h.root.querySelector('.rp-runner-draft-input')!;
    const option = h.root.querySelector('.rp-answer-btn')!;
    const edit = (value: string) => {
      draft.value = value;
      draft.dispatchEvent({ type: 'input' });
    };
    expect(hintKeys(h.root)).not.toContain('V');
    edit('Draft');
    expect(hintKeys(h.root)).toContain('V');
    const firstHint = h.root.querySelector('.rp-runner-key-hint')!;
    edit('Drafted');
    expect(h.root.querySelector('.rp-runner-key-hint')).toBe(firstHint);
    edit('  ');
    expect(hintKeys(h.root)).not.toContain('V');
    expect(h.host.handleKeydown(keyboard({ code: 'KeyV' }).event)).toBe(false);
    edit('Drafted conclusion');
    expect(h.host.handleKeydown(keyboard({ code: 'KeyV', key: 'v' }).event)).toBe(true);
    expect(hintKeys(h.root)).toEqual([]);
    expect(h.root.querySelector('.rp-answer-btn')).toBe(option);
    expect(option.getAttribute('aria-keyshortcuts')).toBeNull();
    expect(optionKeys(h.root)).toEqual(['', '']);
    expect(h.host.handleKeydown(keyboard({ code: 'Digit1' }).event)).toBe(false);
    expect(h.host.handleKeydown(keyboard({ code: 'KeyV' }).event)).toBe(false);
    await flushMicrotasks();
    expect(text).toBe('SeedDrafted conclusion');
    expect(hintKeys(h.root)).toEqual(['1–2', 'S', 'C', 'H', 'Esc']);
    expect(optionKeys(h.root)).toEqual(['1', '2']);
    expect(h.root.querySelector('.rp-answer-btn')?.getAttribute('aria-keyshortcuts')).toBe('1');
    edit('Changed');
    expect(hintKeys(h.root)).toContain('V');
    edit('Drafted conclusion');
    expect(hintKeys(h.root)).not.toContain('V');
    h.host.dispose();
  });

  it('focuses the first blank free-text field with F', async () => {
    const h = harness(freeTextDraftGraph());
    await h.host.mount(h.root as unknown as HTMLElement);
    const [first, second] = h.root.querySelectorAll('.rp-free-text-answer-textarea');
    expect(first).toBeDefined();
    expect(second).toBeDefined();

    first!.value = 'already typed';
    first!.dispatchEvent({ type: 'input' });

    expect(h.host.handleKeydown(keyboard({ code: 'KeyF', key: 'f' }).event)).toBe(true);
    expect(second!.focusCount).toBe(1);
    expect(first!.focusCount).toBe(0);
    h.host.dispose();
  });

  it('leaves V native during snippet fill and restores it on Back', async () => {
    const h = harness(snippetGraph(false), '{}', true);
    h.plugin.snippetService.load.mockResolvedValue(reportTemplate);
    await h.host.mount(h.root as unknown as HTMLElement);
    const draft = h.root.querySelector('.rp-runner-draft-input')!;
    draft.value = 'Conclusion';
    draft.dispatchEvent({ type: 'input' });
    selectReport();
    await flushMicrotasks();
    expect(getFillModalInstances()).toHaveLength(1);
    expect(hintKeys(h.root)).not.toContain('V');
    const insert = keyboard({ code: 'KeyV' });
    expect(h.host.handleKeydown(insert.event)).toBe(false);
    expect(insert.preventDefault).not.toHaveBeenCalled();
    expect(h.withTargetNoteLock).not.toHaveBeenCalled();
    expect(h.host.handleKeydown(keyboard({ code: 'KeyZ' }).event)).toBe(true);
    expect(hintKeys(h.root)).toContain('V');
    h.host.dispose();
  });

  it('offers only Esc during recovery, then restores the shortcuts of the next question', async () => {
    const h = harness(twoOptionGraph(), '{}', true);
    await h.host.mount(h.root as unknown as HTMLElement);
    h.app.vault.process.mockRejectedValueOnce(new Error('Synthetic failure'));
    const warning = vi.spyOn(console, 'error').mockImplementation(() => {});
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    await flushMicrotasks();
    warning.mockRestore();
    const draft = h.root.querySelector('.rp-runner-draft-input')!;
    draft.value = 'Still editable';
    draft.dispatchEvent({ type: 'input' });
    expect(hintKeys(h.root)).toEqual(['Esc']);
    for (const code of ['KeyZ', 'KeyS', 'KeyH', 'KeyC', 'KeyV', 'Digit1']) {
      const { event, preventDefault } = keyboard({ code });
      expect(h.host.handleKeydown(event)).toBe(false);
      expect(preventDefault).not.toHaveBeenCalled();
    }
    expect(h.host.handleKeydown(keyboard({ code: 'Escape' }).event)).toBe(true);
    expect(confirmations).toHaveLength(1);
    confirmations[0]!.resolve('cancel');
    await flushMicrotasks();
    h.root.querySelector('.rp-answer-btn')!.dispatchEvent({ type: 'click' });
    expect(hintKeys(h.root)).toEqual([]);
    await flushMicrotasks();
    expect(hintKeys(h.root)).toEqual(['1', 'Z', 'S', 'C', 'V', 'H', 'Esc']);
    h.host.dispose();
  });

  it('keeps the same buttons and hints while blocking input and routing Esc to the busy notice', async () => {
    const h = harness(twoOptionGraph());
    const pendingRead = deferred<string>();
    h.app.vault.read.mockImplementation((file: { path: string }) =>
      file.path === h.protocolFile.path ? Promise.resolve('{}') : pendingRead.promise);
    await h.host.mount(h.root as unknown as HTMLElement);
    const before = hintKeys(h.root);
    const button = h.root.querySelector('.rp-answer-btn')!;
    button.dispatchEvent({ type: 'click' });
    await flushMicrotasks(2);

    expect(hintKeys(h.root)).toEqual(before);
    expect(h.root.querySelector('.rp-answer-btn')).toBe(button);
    const { event, preventDefault } = keyboard({ code: 'Digit1', key: '1' });
    expect(h.host.handleKeydown(event)).toBe(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(h.host.handleKeydown(keyboard({ code: 'Escape' }).event)).toBe(true);
    expect(h.notify).toHaveBeenCalledWith(h.plugin.i18n.t('protocolRunner.processing'));
    expect(h.onRequestClose).not.toHaveBeenCalled();
    pendingRead.resolve('Seed\n');
    await flushMicrotasks();
    expect(h.root.querySelector('.rp-answer-btn')).not.toBe(button);
    expect(h.root.querySelector('.rp-runner-session-actions')?.getAttribute('aria-busy')).toBeNull();
    h.host.dispose();
  });
});
