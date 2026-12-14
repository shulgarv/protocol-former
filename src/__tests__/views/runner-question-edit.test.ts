import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TFile, TFolder, type App } from 'obsidian';
import { createEmptyProtocolDocument, type ProtocolDocumentV1 } from '../../protocol/protocol-document';
import { ProtocolDocumentParser } from '../../protocol/protocol-document-parser';
import { ProtocolDocumentStore } from '../../protocol/protocol-document-store';
import { withProtocolFileLock } from '../../protocol/protocol-file-lock';
import type { SnippetService } from '../../snippets/snippet-service';
import { RunnerSessionHost } from '../../views/runner-session-host';
import type { SnippetTreePickerOptions } from '../../views/snippet-tree-picker';
import {
  deferred, getPickerMockInstances, makeBaseApp, makeBasePlugin, makeEl, resetPickerMockInstances, type MockEl,
} from '../runner/runner-renderer-host-fixtures';

vi.mock('obsidian', async () => (await import('../runner/runner-renderer-host-fixtures')).createObsidianModuleMock());
vi.mock('../../views/snippet-tree-picker', async () =>
  (await import('../runner/runner-renderer-host-fixtures')).createSnippetTreePickerMock());

function protocol(loop = false): ProtocolDocumentV1 {
  const doc = createEmptyProtocolDocument('test', 'Test', new Date(0), 'start');
  const rect = { x: 300, y: 0, width: 200, height: 80 };
  doc.nodes.push(
    { ...rect, id: 'opening', kind: 'text-block', fields: { content: 'Opening' } },
    { ...rect, id: 'q', kind: 'question', fields: { questionText: 'First', loop, optionOrder: ['old', 'free', 'stale'] } },
    { ...rect, x: 580, id: 'a', kind: 'answer', fields: { answerText: 'Old' } },
    { ...rect, id: 'f', kind: 'answer', fields: { freeText: true, displayLabel: 'Custom' } },
    { ...rect, id: 'next', kind: 'question', fields: { questionText: 'Second' } },
    { ...rect, id: 'last', kind: 'answer', fields: { answerText: 'Last' } },
  );
  doc.edges.push(
    { id: 's', fromNodeId: 'start', toNodeId: 'opening' },
    { id: 'o', fromNodeId: 'opening', toNodeId: 'q' },
    { id: 'free', fromNodeId: 'q', toNodeId: 'f' },
    { id: 'old', fromNodeId: 'q', toNodeId: 'a' },
    { id: 'next-a', fromNodeId: 'a', toNodeId: 'next' },
    { id: 'next-f', fromNodeId: 'f', toNodeId: 'next' },
    { id: 'end', fromNodeId: 'next', toNodeId: 'last' },
  );
  if (loop) doc.edges.push({ id: 'exit', fromNodeId: 'q', toNodeId: 'next', label: 'Exit', isLoopExit: true });
  return doc;
}

const click = (element: MockEl) => element.dispatchEvent({ type: 'click' });
const type = (element: MockEl, value: string) => {
  element.value = value;
  element.dispatchEvent({ type: 'input' });
};

async function mount(doc = protocol(), path = 'Protocols/test.rp.json') {
  const plugin = makeBasePlugin();
  const app = makeBaseApp(plugin);
  const file = Object.assign(new TFile(), { path });
  const note = Object.assign(new TFile(), { path: 'bound.md' });
  const snippet = Object.assign(new TFile(), { path: 'Snippets/report.md' });
  const folder = Object.assign(new TFolder(), { path: 'Snippets/Group' });
  let raw = JSON.stringify(doc);
  let output = '';
  const write = vi.fn(async (_path: string, value: string) => { raw = value; });
  Object.assign(app.vault, { adapter: { exists: async () => true, read: async () => raw, write } });
  app.vault.getAbstractFileByPath.mockImplementation(p => [file, note, snippet, folder].find(f => f.path === p) ?? null);
  app.vault.read.mockImplementation(async f => f === file ? raw : output);
  app.vault.modify.mockImplementation(async (_f, value) => { output = value; });
  const root = makeEl();
  const obsidian = app as unknown as App;
  const refresh = vi.fn();
  const host = new RunnerSessionHost({
    app: obsidian, protocolPath: path, targetNote: note,
    protocolDocumentParser: new ProtocolDocumentParser(), protocolDocumentStore: new ProtocolDocumentStore(obsidian),
    getTextSeparator: () => 'newline', getProtocolFolderPath: () => plugin.settings.protocolFolderPath,
    getSnippetFolderPath: () => 'Snippets', snippetService: plugin.snippetService as unknown as SnippetService,
    t: plugin.i18n.t.bind(plugin.i18n), notify: vi.fn(), onRequestClose: vi.fn(), onProtocolEdited: refresh,
    withTargetNoteLock: async (_path, operation) => operation(),
  });
  expect(await host.mount(root as unknown as HTMLElement)).toBe(true);
  function edit(action?: 'answer' | 'snippet') {
    click(root.querySelector('.rp-edit-question-btn')!);
    const modal = host['questionModal']!;
    const body = modal.contentEl as unknown as MockEl;
    const add = (kind: 'answer' | 'snippet') => {
      click(body.querySelector(`.rp-add-${kind}`)!);
      return modal['child']!.contentEl as unknown as MockEl;
    };
    const child = action ? add(action) : undefined;
    return {
      modal, body, add, child, prompt: body.querySelector('textarea')!,
      confirm: () => click(child!.querySelector('.mod-cta')!),
      save: () => click(body.querySelector('.mod-cta')!),
    };
  }
  return { root, plugin, app, host, edit, note, write, refresh, path, vault: obsidian.vault,
    saved: () => JSON.parse(raw) as ProtocolDocumentV1, change: (other: ProtocolDocumentV1) => { raw = JSON.stringify(other); } };
}

beforeEach(() => { resetPickerMockInstances(); vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('editing the current Runner question', () => {
  it('opens with E, removes only a confirmed node and edges, and clears stale redo without writing the note', async () => {
    const h = await mount();
    click(h.root.querySelector('.rp-answer-btn')!);
    await vi.advanceTimersByTimeAsync(0);
    click(h.root.querySelector('.rp-step-back-btn')!);
    expect(h.host.checkCommand('edit', true)).toBe(true);
    expect(h.host.hasOpenChildModal()).toBe(false);
    expect(h.host.handleKeydown({ code: 'KeyE', preventDefault() {} } as KeyboardEvent)).toBe(true);
    expect(h.host.checkCommand('skip', true)).toBe(false);
    const body = h.host['questionModal']!.contentEl as unknown as MockEl;
    expect(body.querySelector('select')).toBeNull();
    const remove = body.querySelector('.rp-remove-node')!;
    const name = body.querySelector('.rp-option-name')!;
    click(remove);
    expect(name.disabled).toBe(true);
    expect(h.write).not.toHaveBeenCalled();
    click(remove);
    expect(name.disabled).toBe(false);
    click(remove);
    click(body.querySelector('.mod-cta')!);
    await vi.advanceTimersByTimeAsync(0);
    const saved = h.saved();
    expect(saved.nodes.some(n => n.id === 'a')).toBe(false);
    expect(saved.edges.some(edge => edge.fromNodeId === 'a' || edge.toNodeId === 'a')).toBe(false);
    expect(saved.nodes.find(n => n.id === 'q')!.fields['optionOrder']).toEqual(['free', 'stale']);
    expect(h.root.querySelector('.rp-answer-btn')).toBeNull();
    expect(h.root.querySelector('.rp-step-redo-btn')).toBeNull();
    expect(h.app.vault.modify).toHaveBeenCalledOnce();
    expect(h.refresh).toHaveBeenCalledExactlyOnceWith(h.path);
    h.host.dispose();
  });

  it('protects typed answers and refuses deletion that would orphan a downstream question', async () => {
    const doc = protocol();
    doc.edges = doc.edges.filter(edge => edge.id !== 'next-f');
    const h = await mount(doc);
    type(h.root.querySelector('.rp-free-text-answer-textarea')!, 'Pending');
    const edit = h.edit();
    for (const remove of edit.body.querySelectorAll('.rp-remove-node')) {
      click(remove);
      edit.save();
      await vi.advanceTimersByTimeAsync(0);
      expect(edit.body.querySelector('.rp-question-edit-error')!._text).not.toBe('');
      expect(h.write).not.toHaveBeenCalled();
      click(remove);
    }
    expect(h.root.querySelector('.rp-free-text-answer-textarea')!.value).toBe('Pending');
    h.host.dispose();
  });

  it('saves an ordered answer and prompt in one update without flushing the opening or leaking drafts', async () => {
    const h = await mount();
    type(h.root.querySelector('.rp-free-text-answer-textarea')!, 'Private answer');
    type(h.root.querySelector('.rp-runner-draft-input')!, 'Private draft');
    const edit = h.edit('answer');
    edit.prompt.value = 'Updated';
    edit.child!.querySelector('textarea')!.value = 'New text';
    edit.child!.querySelector('input')!.value = 'New button';
    edit.confirm();
    const oldButton = h.root.querySelector('.rp-answer-btn')!;
    click(oldButton);
    edit.save();
    edit.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.write).toHaveBeenCalledTimes(1);
    expect(h.refresh).toHaveBeenCalledExactlyOnceWith(h.path);
    expect(h.app.vault.modify).not.toHaveBeenCalled();
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('Updated');
    expect(h.root.querySelector('.rp-free-text-answer-textarea')!.value).toBe('Private answer');
    expect(h.root.querySelector('.rp-runner-draft-input')!.value).toBe('Private draft');
    const saved = h.saved();
    expect(JSON.stringify(saved)).not.toContain('Private');
    const branch = saved.edges.at(-2)!;
    expect(saved.nodes.find(n => n.id === 'q')).toMatchObject({ text: 'Updated', fields: {
      optionOrder: ['old', 'free', 'stale', branch.id], questionText: 'Updated',
    } });
    expect(saved.nodes.at(-1)).toMatchObject({ id: branch.toNodeId, kind: 'answer', x: 580, y: 104 });
    expect(saved.edges.at(-1)).toMatchObject({ fromNodeId: branch.toNodeId, toNodeId: 'next' });
    const added = h.root.querySelectorAll('.rp-answer-btn')[1]!;
    expect(added._text).toBe('New button');
    expect(added.getAttribute('data-rp-key')).toBe('3');
    click(oldButton);
    click(added);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.note, 'Opening\nNew text');
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('Second');
    const second = h.edit();
    second.prompt.value = 'Updated second';
    second.save();
    await vi.advanceTimersByTimeAsync(0);
    click(h.root.querySelector('.rp-step-back-btn')!);
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('Updated');
    click(h.root.querySelector('.rp-step-redo-btn')!);
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('Updated second');
    expect(h.app.vault.modify).toHaveBeenCalledTimes(1);
    h.host.dispose();
  });

  it('edits captions in place without changing report text or a linked question and cancels just the child', async () => {
    const doc = protocol();
    doc.edges.push({ id: 'direct', fromNodeId: 'q', toNodeId: 'next', label: 'Jump' });
    const h = await mount(doc);
    const edit = h.edit();
    const names = edit.body.querySelectorAll('.rp-option-name');
    expect(names.map(input => input.value)).toEqual(['Old', 'Custom', 'Jump']);
    expect(edit.body.querySelectorAll('.rp-remove-node')).toHaveLength(2);
    names[0]!.value = 'Short';
    names[1]!.value = 'Enter text';
    names[2]!.value = 'Continue';
    edit.add('snippet');
    edit.modal['child']!.close();
    expect(getPickerMockInstances()[0]!.unmounted).toBe(true);
    expect(h.host.hasOpenChildModal()).toBe(true);
    edit.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.write).toHaveBeenCalledOnce();
    expect(h.root.querySelector('.rp-answer-btn')!._text).toBe('Short');
    expect(h.root.querySelector('.rp-free-text-answer-prompt')!._text).toBe('Enter text');
    expect(h.root.querySelector('.rp-question-transition-btn')!._text).toBe('Continue');
    click(h.root.querySelector('.rp-answer-btn')!);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.note, 'Opening\nOld');
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('Second');
    h.host.dispose();
  });

  it('saves several new options and a deletion atomically, retaining order and snippet bindings', async () => {
    const h = await mount();
    const edit = h.edit('snippet');
    const pick = getPickerMockInstances()[0]!.options.onSelect as SnippetTreePickerOptions['onSelect'];
    pick({ kind: 'file', relativePath: 'report.md' });
    edit.confirm();
    const answer = edit.add('answer');
    answer.querySelector('input')!.value = 'Type';
    answer.querySelector('input[type="checkbox"]')!.checked = true;
    click(answer.querySelector('.mod-cta')!);
    click(edit.body.querySelector('.rp-remove-node')!);
    edit.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.write).toHaveBeenCalledOnce();
    expect(h.saved().nodes.slice(-2).map(n => n.fields)).toEqual([
      { snippetPath: 'report.md' }, { answerText: '', freeText: true, displayLabel: 'Type' },
    ]);
    const next = h.edit();
    const names = next.body.querySelectorAll('.rp-option-name');
    expect(names.map(input => input.value)).toEqual(['Custom', 'report', 'Type']);
    names[1]!.value = 'Report button';
    next.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved().nodes.at(-2)!.fields).toEqual({ snippetPath: 'report.md', snippetLabel: 'Report button' });
    h.host.dispose();
  });

  it('requires an explicit route when siblings diverge, then runs the new file-bound snippet', async () => {
    const doc = protocol();
    doc.edges = doc.edges.filter(edge => edge.id !== 'next-f');
    const h = await mount(doc);
    h.plugin.snippetService.resolveSnippet.mockResolvedValue({
      status: 'found', snippet: { kind: 'md', name: 'Report', path: 'report.md', content: 'Inserted' },
    });
    const edit = h.edit('snippet');
    const picker = getPickerMockInstances()[0]!;
    (picker.options.onSelect as SnippetTreePickerOptions['onSelect'])({ kind: 'file', relativePath: 'report.md' });
    edit.confirm();
    expect(h.write).not.toHaveBeenCalled();
    expect(edit.child!.querySelector('.rp-question-edit-error')!._text).not.toBe('');
    edit.child!.querySelector('select')!.value = '0';
    edit.confirm();
    edit.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(picker.unmounted).toBe(true);
    expect(h.saved().nodes.at(-1)?.fields).toEqual({ snippetPath: 'report.md' });
    click(h.root.querySelector('.rp-snippet-branch-btn')!);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.note, 'Opening\nInserted');
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('Second');
    h.host.dispose();
  });

  it('preserves unlisted ordering, concurrent layout edits and the selected folder binding', async () => {
    const doc = protocol();
    delete doc.nodes[2]!.fields['optionOrder'];
    const h = await mount(doc);
    const edit = h.edit('snippet');
    const select = getPickerMockInstances()[0]!.options.onSelect as SnippetTreePickerOptions['onSelect'];
    select({ kind: 'folder', relativePath: 'Group' });
    edit.confirm();
    doc.layoutDirection = 'TB';
    doc.nodes[2]!.x = 800;
    h.change(doc);
    edit.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.saved().nodes[2]).toEqual(doc.nodes[2]);
    expect(h.saved().nodes.at(-1)).toMatchObject({ x: 800, y: 160, fields: { subfolderPath: 'Group' } });
    click(h.root.querySelector('.rp-snippet-branch-btn')!);
    expect(getPickerMockInstances()[1]!.options.rootPath).toBe('Snippets/Group');
    expect(h.root.querySelector('.rp-edit-question-btn')).toBeNull();
    h.host.dispose();
  });

  it('adds a loop body without popping the loop, and retains the original exit', async () => {
    const h = await mount(protocol(true));
    const edit = h.edit('answer');
    expect(edit.child!.querySelector('select')).toBeNull();
    edit.child!.querySelector('textarea')!.value = 'Repeatable';
    edit.confirm();
    edit.save();
    await vi.advanceTimersByTimeAsync(0);
    click(h.root.querySelectorAll('.rp-loop-body-btn').at(-1)!);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.app.vault.modify).toHaveBeenCalledExactlyOnceWith(h.note, 'Opening\nRepeatable');
    expect(h.root.querySelector('.rp-loop-header-text')!._text).toBe('First');
    click(h.root.querySelector('.rp-loop-exit-btn')!);
    await vi.advanceTimersByTimeAsync(0);
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('Second');
    h.host.dispose();
  });

  it('keeps the original question on cancel, validator rejection or write failure and allows retry', async () => {
    const h = await mount();
    const cancelled = h.edit('answer');
    cancelled.prompt.value = 'Discard';
    cancelled.modal.close();
    const edit = h.edit('snippet');
    (getPickerMockInstances()[0]!.options.onSelect as SnippetTreePickerOptions['onSelect'])({ kind: 'file', relativePath: 'missing.md' });
    edit.confirm();
    edit.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.write).not.toHaveBeenCalled();
    expect(edit.body.querySelector('.rp-question-edit-error')!._text).toContain('missing.md');
    edit.modal.close();
    const retry = h.edit();
    retry.prompt.value = 'Retry';
    h.write.mockRejectedValueOnce(new Error('disk full'));
    retry.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('First');
    expect(h.host.hasOpenChildModal()).toBe(true);
    retry.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.root.querySelector('.rp-question-text')!._text).toBe('Retry');
    h.host.dispose();
  });

  it('does not expose edits for managed protocols or overwrite a changed graph', async () => {
    const managed = await mount(protocol(), 'Protocols/library/pkg/test.rp.json');
    expect(managed.root.querySelector('.rp-edit-question-btn')).toBeNull();
    managed.host.dispose();
    const h = await mount();
    const edit = h.edit();
    edit.prompt.value = 'Mine';
    const external = h.saved();
    external.nodes[2]!.fields['questionText'] = 'Theirs';
    h.change(external);
    edit.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.write).not.toHaveBeenCalled();
    expect(h.host.hasOpenChildModal()).toBe(true);
    h.host.dispose();
  });

  it('rechecks the library root when the store lock is acquired', async () => {
    const h = await mount(protocol(), 'New/library/pkg/test.rp.json');
    const gate = deferred<void>();
    const locked = withProtocolFileLock(h.vault, h.path, () => gate.promise);
    const edit = h.edit();
    edit.prompt.value = 'Not allowed';
    edit.save();
    h.plugin.settings.protocolFolderPath = 'New';
    gate.resolve();
    await locked;
    await vi.advanceTimersByTimeAsync(0);
    expect(h.write).not.toHaveBeenCalled();
    h.host.dispose();
  });

  it('abandons edits queued behind the file lock if the session closes', async () => {
    const h = await mount();
    const gate = deferred<void>();
    const locked = withProtocolFileLock(h.vault, h.path, () => gate.promise);
    const edit = h.edit();
    edit.prompt.value = 'Too late';
    edit.save();
    h.host.dispose();
    gate.resolve();
    await locked;
    await vi.advanceTimersByTimeAsync(0);
    expect(h.write).not.toHaveBeenCalled();
    expect(h.refresh).not.toHaveBeenCalled();
  });

  it('closes the nested picker on disposal and ignores a late selection', async () => {
    const h = await mount();
    const edit = h.edit('snippet');
    const picker = getPickerMockInstances()[0]!;
    const add = edit.child!.querySelector('.mod-cta')!;
    h.host.dispose();
    expect(picker.unmounted).toBe(true);
    (picker.options.onSelect as SnippetTreePickerOptions['onSelect'])({ kind: 'file', relativePath: 'report.md' });
    click(add);
    expect(edit.body.children).toHaveLength(0);
    expect(edit.child!.children).toHaveLength(0);
    expect(h.write).not.toHaveBeenCalled();
  });

  it('does not project a late successful write after disposal', async () => {
    const h = await mount();
    const gate = deferred<void>();
    h.write.mockReturnValueOnce(gate.promise);
    const edit = h.edit();
    edit.prompt.value = 'Pending';
    edit.save();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.write).toHaveBeenCalledOnce();
    h.host.dispose();
    gate.resolve();
    await vi.advanceTimersByTimeAsync(0);
    expect(h.root.children).toHaveLength(0);
    expect(h.refresh).not.toHaveBeenCalled();
  });
});
