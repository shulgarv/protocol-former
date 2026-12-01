import { describe, expect, it, vi } from 'vitest';
import type { App } from 'obsidian';
import { ProtocolStartModal, MarkdownTargetPicker } from '../../views/protocol-start-modal';
import type { MockElement } from '../../__mocks__/obsidian';

const t = (key: string) => key;
function button(modal: ProtocolStartModal): MockElement {
  return (modal.contentEl as unknown as MockElement).querySelector('button')!;
}
describe('Protocol start guidance lifecycle', () => {
  it('is inert until an explicit action, names its dialog and prevents duplicate actions', async () => {
    let finish!: () => void;
    const action = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const modal = new ProtocolStartModal({} as App, t, 'firstRun.noTarget', [{ label: 'firstRun.demo', run: action }]);
    modal.onOpen();
    expect(action).not.toHaveBeenCalled();
    expect(modal.titleEl.textContent).toBe('firstRun.title');
    button(modal).click(); button(modal).click();
    expect(action).toHaveBeenCalledTimes(1);
    finish(); await Promise.resolve();
  });
  it('shows failures inline, allows retry, and makes detached controls inert after close', async () => {
    const action = vi.fn().mockRejectedValue(new Error('synthetic'));
    const modal = new ProtocolStartModal({} as App, t, 'firstRun.noTarget', [{ label: 'firstRun.demo', run: action }]);
    modal.onOpen(); const control = button(modal);
    control.click(); await new Promise(resolve => setTimeout(resolve, 0));
    expect((modal.contentEl as unknown as MockElement).querySelector('p[role="alert"]')?.textContent).toBe('firstRun.failed');
    control.click(); await Promise.resolve(); expect(action).toHaveBeenCalledTimes(2);
    modal.onClose(); control.click(); expect(action).toHaveBeenCalledTimes(2);
  });
  it('filters existing Markdown targets and makes cancelled picker callbacks inert', async () => {
    const note = { path: 'Notes/example.md' } as import('obsidian').TFile;
    const choose = vi.fn();
    const picker = new MarkdownTargetPicker({ vault: { getMarkdownFiles: () => [note] } } as unknown as App, t, choose, vi.fn());
    expect(picker.getSuggestions('EXAMPLE')).toEqual([note]);
    expect(picker.getSuggestions('absent')).toEqual([]);
    picker.onClose(); await Promise.resolve(); picker.onChooseSuggestion(note);
    expect(choose).not.toHaveBeenCalled();
  });
  it('dispatches once even when the host closes the picker before selection', () => {
    const choose = vi.fn();
    const note = { path: 'example.md' } as import('obsidian').TFile;
    const picker = new MarkdownTargetPicker({} as App, t, choose, vi.fn());
    picker.onClose(); picker.onChooseSuggestion(note); picker.onChooseSuggestion(note);
    expect(choose).toHaveBeenCalledExactlyOnceWith(note);
  });
  it('keeps the action lock through child selection and the awaited note open', async () => {
    const pickers: MarkdownTargetPicker[] = [];
    const open = vi.spyOn(MarkdownTargetPicker.prototype, 'open').mockImplementation(function (this: MarkdownTargetPicker) { pickers.push(this); });
    let finish!: () => void;
    const other = vi.fn(async () => {});
    const choosing = vi.fn(() => new Promise<void>(resolve => { finish = resolve; }));
    const modal = new ProtocolStartModal({} as App, t, 'firstRun.noTarget', [
      { label: 'firstRun.chooseNote', run: async () => { await modal.chooseTarget(choosing); } },
      { label: 'firstRun.demoNote', run: other },
    ]);
    try {
      modal.onOpen(); button(modal).click(); await Promise.resolve();
      const second = (modal.contentEl as unknown as MockElement).querySelectorAll('button')[1]!;
      second.click(); expect(other).not.toHaveBeenCalled();
      const note = { path: 'example.md' } as import('obsidian').TFile;
      pickers[0]!.onClose(); pickers[0]!.onChooseSuggestion(note);
      await Promise.resolve(); second.click(); expect(other).not.toHaveBeenCalled();
      finish(); await new Promise(resolve => setTimeout(resolve, 0));
      second.click(); expect(other).toHaveBeenCalledTimes(1);
    } finally { modal.onClose(); open.mockRestore(); }
  });
  it('invalidates awaited work when closed', async () => {
    let finish!: () => void; let live!: () => boolean;
    const modal = new ProtocolStartModal({} as App, t, 'firstRun.noTarget', [{ label: 'firstRun.demo', run: async isLive => { live = isLive; await new Promise<void>(r => { finish = r; }); } }]);
    modal.onOpen(); button(modal).click(); expect(live()).toBe(true);
    modal.onClose(); finish(); await Promise.resolve(); expect(live()).toBe(false);
  });
});
