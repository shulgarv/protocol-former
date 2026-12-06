import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TFile } from 'obsidian';
import RadiProtocolPlugin from '../main';
import { ProtocolStartModal } from '../views/protocol-start-modal';
import { ProtocolPickerSuggestModal } from '../views/protocol-picker-modal';
import { I18nService } from '../i18n';
import * as resolver from '../protocol/protocol-file-resolver';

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
  it('offers only the existing-note chooser when there is no Markdown target', async () => {
    const { plugin, modals } = harness(null, '');
    await plugin.handleRunProtocolInline();
    expect(modals[0]!.contentEl.querySelector('p')?.textContent).toContain('Choose an existing Markdown note');
    expect(Array.from(modals[0]!.contentEl.querySelectorAll('button'), el => el.textContent)).toEqual(['Choose Markdown note']);
    expect(plugin.openRunnerSession).not.toHaveBeenCalled();
  });
  it('keeps the configured Run command on the direct picker path and captures the target', async () => {
    const note = file('example.md'); const protocol = file('Protocols/example.rp.json');
    const { plugin, modals } = harness(note);
    vi.spyOn(resolver, 'resolveProtocolDocumentFiles').mockReturnValue([protocol]);
    const pickers: ProtocolPickerSuggestModal[] = [];
    vi.spyOn(ProtocolPickerSuggestModal.prototype, 'open').mockImplementation(function (this: ProtocolPickerSuggestModal) { pickers.push(this); });
    await plugin.handleRunProtocolInline();
    expect(modals).toHaveLength(0);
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
    expect(Array.from(modals[0]!.contentEl.querySelectorAll('button'), el => el.textContent)).toEqual(['Try again', 'Create protocol', 'Open settings', 'Open Community library']);
    expect(plugin.libraryService.listInstalled).not.toHaveBeenCalled();
    expect(plugin.activateLibraryView).not.toHaveBeenCalled();
    click(modals[0]!, 'Open Community library'); await tick();
    expect(plugin.activateLibraryView).toHaveBeenCalledTimes(1);
    expect(modals[0]!.contentEl.querySelectorAll('button')).toHaveLength(0);
  });
  it('opens Settings and retries with the current folder and original note', async () => {
    const note = file('example.md'); const { plugin, modals } = harness(note, '');
    const protocol = file('Configured/example.rp.json');
    const resolveFiles = vi.spyOn(resolver, 'resolveProtocolDocumentFiles').mockReturnValue([protocol]);
    const settings = { open: vi.fn(), openTabById: vi.fn() };
    plugin.app.setting = settings;
    const pickers: ProtocolPickerSuggestModal[] = [];
    vi.spyOn(ProtocolPickerSuggestModal.prototype, 'open').mockImplementation(function (this: ProtocolPickerSuggestModal) { pickers.push(this); });
    await plugin.handleRunProtocolInline();
    expect(modals[0]!.contentEl.querySelector('p')?.textContent).toContain('Apply paths');
    expect(Array.from(modals[0]!.contentEl.querySelectorAll('button'), el => el.textContent)).toEqual(['Open settings', 'Try again']);
    expect(resolveFiles).not.toHaveBeenCalled();
    click(modals[0]!, 'Open settings'); await tick();
    expect(settings.open).toHaveBeenCalledOnce(); expect(settings.openTabById).toHaveBeenCalledWith('radiprotocol');
    plugin.settings.protocolFolderPath = 'Configured';
    plugin.app.workspace.getActiveFile = () => file('other.md');
    click(modals[0]!, 'Try again'); await tick();
    expect(resolveFiles).toHaveBeenCalledWith(plugin.app.vault, 'Configured');
    expect(pickers).toHaveLength(1);
    pickers[0]!.onChooseSuggestion({ file: protocol, name: 'example' });
    expect(plugin.openRunnerSession).toHaveBeenCalledWith({ protocolPath: protocol.path, targetNote: note });
  });
  it.each(['continue', 'close', 'delete', 'unload'])('handles %s while opening the chosen target before resuming', async reason => {
    const { plugin, modals, entries, openFile } = harness(null);
    plugin.pickerModal = null; plugin.inlineRunners = new Map(); plugin.sidebarRunnersByNote = new Map();
    plugin.app.workspace.detachLeavesOfType = vi.fn();
    const note = file('chosen.md'); entries.set(note.path, note);
    const resolveFiles = vi.spyOn(resolver, 'resolveProtocolDocumentFiles').mockReturnValue([]);
    let selected!: (file: TFile) => Promise<void>;
    let choosing!: Promise<void>;
    vi.spyOn(ProtocolStartModal.prototype, 'chooseTarget').mockImplementation(callback => new Promise<void>((resolve, reject) => {
      selected = chosen => { choosing = callback(chosen); void choosing.then(resolve, reject); return choosing; };
    }));
    let finish!: () => void;
    openFile.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    await plugin.handleRunProtocolInline(); click(modals[0]!, 'Choose Markdown note');
    void selected(note);
    expect(openFile).toHaveBeenCalledWith(note);
    expect(resolveFiles).not.toHaveBeenCalled();
    if (reason === 'close') modals[0]!.onClose();
    if (reason === 'delete') entries.clear();
    if (reason === 'unload') await plugin.onunload();
    finish(); await choosing.catch(() => {}); await tick();
    expect(modals).toHaveLength(reason === 'continue' ? 2 : 1);
    if (reason === 'continue') expect(modals[1]!.contentEl.querySelector('p')?.textContent).toContain('No protocols found');
    else expect(resolveFiles).not.toHaveBeenCalled();
    if (reason === 'delete') expect(modals[0]!.contentEl.querySelector('p[role="alert"]')).not.toBeNull();
    if (reason === 'unload') expect(modals[0]!.contentEl.querySelectorAll('button')).toHaveLength(0);
    expect(plugin.openRunnerSession).not.toHaveBeenCalled();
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
    await plugin.handleRunProtocolInline(); click(modals[0]!, 'Choose Markdown note');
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
    await plugin.handleRunProtocolInline(); click(modals[0]!, 'Create protocol');
    if (reason === 'unload') await plugin.onunload(); else modals[0]!.onClose();
    finish([]); await tick();
    expect(open).not.toHaveBeenCalled(); expect(plugin.pickerModal).toBeNull();
  });
});
