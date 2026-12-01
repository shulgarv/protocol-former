import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TFile } from 'obsidian';
import RadiProtocolPlugin from '../main';
import { ProtocolStartModal } from '../views/protocol-start-modal';
import { ProtocolPickerSuggestModal } from '../views/protocol-picker-modal';
import { I18nService } from '../i18n';
import { ensureDemoProtocol } from '../protocol/demo-protocol';
import { ensureDemoNote } from '../utils/demo-note';
import * as resolver from '../protocol/protocol-file-resolver';
vi.mock('../protocol/demo-protocol', () => ({ ensureDemoProtocol: vi.fn() }));
vi.mock('../utils/demo-note', () => ({ ensureDemoNote: vi.fn() }));

const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function file(path: string): TFile { return Object.assign(new TFile(), { path, extension: path.endsWith('.md') ? 'md' : 'json' }); }
function harness(target: TFile | null = file('example.md'), folder = 'Protocols') {
  const plugin = Object.create(RadiProtocolPlugin.prototype);
  const openFile = vi.fn(async (_file: TFile) => {});
  const entries = new Map(target === null ? [] : [[target.path, target]]);
  plugin.app = { workspace: { getActiveFile: () => target, getLeaf: () => ({ openFile }) }, vault: { getAbstractFileByPath: (path: string) => entries.get(path) ?? null } };
  plugin.settings = { protocolFolderPath: folder }; plugin.i18n = new I18nService('en');
  plugin.manifest = { id: 'radiprotocol' };
  plugin.openRunnerSession = vi.fn(async () => {});
  plugin.libraryService = { listInstalled: vi.fn(async () => []) };
  const modals: ProtocolStartModal[] = [];
  vi.spyOn(ProtocolStartModal.prototype, 'open').mockImplementation(function (this: ProtocolStartModal) { modals.push(this); this.onOpen(); });
  const close = vi.spyOn(ProtocolStartModal.prototype, 'close').mockImplementation(function (this: ProtocolStartModal) { this.onClose(); });
  return { plugin, modals, close, entries, openFile };
}
function click(modal: ProtocolStartModal, label: string) {
  const button = Array.from(modal.contentEl.querySelectorAll('button')).find(el => el.textContent === label);
  expect(button).toBeDefined(); button!.click();
}

describe('first-run composition', () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.restoreAllMocks());
  it('guides missing targets and folders without creating protocols or launching a runner', () => {
    const { plugin, modals } = harness(null, '');
    plugin.showProtocolStart(true);
    expect(modals[0]!.contentEl.querySelector('p')?.textContent).toContain('Open a Markdown note');
    expect(modals[0]!.contentEl.querySelector('button')?.textContent).toBe('Choose Markdown note');
    plugin.showProtocolStart(true, file('example.md'));
    expect(modals[1]!.contentEl.querySelector('p')?.textContent).toContain('Apply paths');
    expect(modals[1]!.contentEl.querySelector('button')?.textContent).toBe('Open settings');
    expect(ensureDemoProtocol).not.toHaveBeenCalled(); expect(ensureDemoNote).not.toHaveBeenCalled();
    expect(plugin.openRunnerSession).not.toHaveBeenCalled();
  });
  it('keeps the configured Run command on the direct picker path and captures the target', async () => {
    const note = file('example.md'); const protocol = file('Protocols/example.rp.json');
    const { plugin, modals } = harness(note);
    vi.spyOn(resolver, 'resolveProtocolDocumentFiles').mockReturnValue([protocol]);
    const pickers: ProtocolPickerSuggestModal[] = [];
    vi.spyOn(ProtocolPickerSuggestModal.prototype, 'open').mockImplementation(function (this: ProtocolPickerSuggestModal) { pickers.push(this); });
    await plugin.handleRunProtocolInline();
    expect(modals).toHaveLength(0); expect(ensureDemoProtocol).not.toHaveBeenCalled();
    expect(pickers).toHaveLength(1);
    pickers[0]!.onChooseSuggestion({ file: protocol, name: 'example' });
    expect(plugin.openRunnerSession).toHaveBeenCalledWith({ protocolPath: protocol.path, targetNote: note });
  });
  it('shows actionable empty-folder choices without contacting the library', async () => {
    const { plugin, modals } = harness();
    vi.spyOn(resolver, 'resolveProtocolDocumentFiles').mockReturnValue([]);
    plugin.activateLibraryView = vi.fn(async () => {});
    await plugin.handleRunProtocolInline();
    expect(modals[0]!.contentEl.querySelector('p')?.textContent).toContain('No protocols found');
    expect(plugin.libraryService.listInstalled).not.toHaveBeenCalled();
    expect(plugin.activateLibraryView).not.toHaveBeenCalled();
    click(modals[0]!, 'Open Community library'); await tick();
    expect(plugin.activateLibraryView).toHaveBeenCalledTimes(1);
    expect(modals[0]!.contentEl.querySelectorAll('button')).toHaveLength(0);
  });
  it('creates nothing before consent and binds awaited demo to the original target', async () => {
    const note = file('example.md'); const { plugin, modals } = harness(note);
    let active = note; plugin.app.workspace.getActiveFile = () => active;
    let finish!: (file: TFile) => void;
    vi.mocked(ensureDemoProtocol).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    plugin.showProtocolStart(true);
    expect(ensureDemoProtocol).not.toHaveBeenCalled();
    click(modals[0]!, 'Try demo protocol'); active = file('other.md');
    finish(file('Protocols/demo.rp.json')); await tick();
    expect(plugin.openRunnerSession).toHaveBeenCalledWith({ protocolPath: 'Protocols/demo.rp.json', targetNote: note });
  });
  it.each(['close', 'delete', 'folder-change'])('suppresses runner launch after %s during demo creation', async reason => {
    const note = file('example.md'); const { plugin, modals, entries } = harness(note);
    let finish!: (file: TFile) => void;
    vi.mocked(ensureDemoProtocol).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    plugin.showProtocolStart(true); click(modals[0]!, 'Try demo protocol');
    if (reason === 'close') modals[0]!.onClose();
    if (reason === 'delete') entries.clear();
    if (reason === 'folder-change') plugin.settings.protocolFolderPath = 'Elsewhere';
    finish(file('Protocols/demo.rp.json')); await tick();
    expect(plugin.openRunnerSession).not.toHaveBeenCalled();
  });
  it('opens the chosen target before resuming and ignores close during that open', async () => {
    const { plugin, modals, entries, openFile } = harness(null);
    const note = file('chosen.md'); entries.set(note.path, note);
    let selected!: (file: TFile) => Promise<void>;
    vi.spyOn(ProtocolStartModal.prototype, 'chooseTarget').mockImplementation(callback => { selected = callback; return Promise.resolve(); });
    let finish!: () => void;
    openFile.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    plugin.showProtocolStart(true); click(modals[0]!, 'Choose Markdown note');
    const choosing = selected(note);
    expect(openFile).toHaveBeenCalledWith(note);
    modals[0]!.onClose(); finish(); await choosing;
    expect(modals).toHaveLength(1); expect(ensureDemoProtocol).not.toHaveBeenCalled();
  });
  it('unload closes guidance and suppresses a pending demo continuation', async () => {
    const { plugin, modals } = harness();
    plugin.pickerModal = null; plugin.inlineRunners = new Map(); plugin.sidebarRunnersByNote = new Map();
    plugin.app.workspace.detachLeavesOfType = vi.fn();
    let finish!: (file: TFile) => void;
    vi.mocked(ensureDemoProtocol).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    plugin.showProtocolStart(true); click(modals[0]!, 'Try demo protocol');
    await plugin.onunload(); finish(file('Protocols/demo.rp.json')); await tick();
    expect(plugin.openRunnerSession).not.toHaveBeenCalled();
    expect(modals[0]!.contentEl.querySelectorAll('button')).toHaveLength(0);
  });
  it('unload closes an open child picker and prevents a late target selection', async () => {
    const { plugin, modals } = harness(null);
    plugin.pickerModal = null; plugin.inlineRunners = new Map(); plugin.sidebarRunnersByNote = new Map();
    plugin.app.workspace.detachLeavesOfType = vi.fn();
    const closeChild = vi.fn();
    const { MarkdownTargetPicker } = await import('../views/protocol-start-modal');
    const pickers: InstanceType<typeof MarkdownTargetPicker>[] = [];
    const open = vi.spyOn(MarkdownTargetPicker.prototype, 'open').mockImplementation(function (this: InstanceType<typeof MarkdownTargetPicker>) { pickers.push(this); });
    const close = vi.spyOn(MarkdownTargetPicker.prototype, 'close').mockImplementation(function (this: InstanceType<typeof MarkdownTargetPicker>) { closeChild(); this.onClose(); });
    plugin.showProtocolStart(true); click(modals[0]!, 'Choose Markdown note');
    await plugin.onunload(); await tick();
    pickers[0]!.onChooseSuggestion(file('late.md'));
    expect(closeChild).toHaveBeenCalledTimes(1); expect(modals).toHaveLength(1);
    expect(plugin.openRunnerSession).not.toHaveBeenCalled();
    open.mockRestore(); close.mockRestore();
  });
  it.each(['close', 'unload'])('does not open an editor picker after guidance %s during context lookup', async reason => {
    const { plugin, modals } = harness();
    plugin.pickerModal = null; plugin.inlineRunners = new Map(); plugin.sidebarRunnersByNote = new Map();
    plugin.app.workspace.detachLeavesOfType = vi.fn();
    vi.spyOn(resolver, 'resolveProtocolDocumentFiles').mockReturnValue([]);
    let finish!: (records: never[]) => void;
    plugin.libraryService.listInstalled.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const { ProtocolEditorPickerModal } = await import('../views/protocol-picker-modal');
    const open = vi.spyOn(ProtocolEditorPickerModal.prototype, 'open').mockImplementation(() => {});
    plugin.showProtocolStart(false); click(modals[0]!, 'Create protocol');
    if (reason === 'unload') await plugin.onunload(); else modals[0]!.onClose();
    finish([]); await tick();
    expect(open).not.toHaveBeenCalled(); expect(plugin.pickerModal).toBeNull();
  });
  it('creates/opens the demo note only explicitly and preserves it when close wins', async () => {
    const { plugin, modals, entries, openFile } = harness(null);
    const note = file('demo.md'); entries.set(note.path, note);
    let finish!: (note: TFile) => void;
    vi.mocked(ensureDemoNote).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    plugin.showProtocolStart(true); expect(ensureDemoNote).not.toHaveBeenCalled();
    click(modals[0]!, 'Create/open demo note'); modals[0]!.onClose(); finish(note); await tick();
    expect(openFile).not.toHaveBeenCalled(); expect(plugin.openRunnerSession).not.toHaveBeenCalled();
  });
});
