import { describe, expect, it, vi } from 'vitest';
import type RadiProtocolPlugin from '../../main';
import type { ShortcutOverrides } from '../../runner/shortcuts';
import { I18nService } from '../../i18n';
import { HotkeysModal } from '../../views/hotkeys-modal';
import type { MockEl } from '../runner/runner-renderer-host-fixtures';

vi.mock('obsidian', async () => ({
  ...(await import('../runner/runner-renderer-host-fixtures')).createObsidianModuleMock(),
  Platform: { isMacOS: false },
}));

function setup(runnerShortcuts: ShortcutOverrides = {}) {
  const listeners = new Set<(event: KeyboardEvent) => void>();
  const settings = { runnerShortcuts };
  const saveShortcut = vi.fn(async (action: string, keys: string[]) => {
    settings.runnerShortcuts = { ...settings.runnerShortcuts, [action]: keys };
  });
  const getHotkeys = vi.fn(() => [{ modifiers: ['Mod', 'Shift'], key: 'G' }]);
  const setting = { open: vi.fn(), openTabById: vi.fn() };
  const dismissed = vi.fn();
  const modal = new HotkeysModal({
    app: { hotkeyManager: { getHotkeys }, setting }, settings, saveShortcut, i18n: new I18nService('en'),
    commandNames: [{ id: 'run-protocol-inline', name: 'Run protocol' }], manifest: { id: 'radiprotocol' },
  } as unknown as RadiProtocolPlugin, dismissed);
  const body = modal.contentEl as unknown as MockEl;
  Object.assign(modal.modalEl, { addClass: vi.fn() });
  Object.assign(body, { ownerDocument: { defaultView: {
    addEventListener: (_type: string, handler: (event: KeyboardEvent) => void) => listeners.add(handler),
    removeEventListener: (_type: string, handler: (event: KeyboardEvent) => void) => listeners.delete(handler),
  } } });
  modal.open();
  const click = (button: MockEl) => button.dispatchEvent({ type: 'click' });
  const press = (code: string, props: Partial<KeyboardEvent> = {}) => {
    for (const listener of listeners) listener({
      code, ...props, target: body, preventDefault: vi.fn(), stopImmediatePropagation: vi.fn(),
    } as unknown as KeyboardEvent);
  };
  const rows = () => body.querySelectorAll('.rp-hotkey-row');
  const filter = (value: string) => {
    const search = body.querySelector('input')!;
    search.value = value;
    search.dispatchEvent({ type: 'input' });
  };
  const button = (text: string) => rows()[0]!.querySelectorAll('button').find(el => el._text === text)!;
  const chips = () => rows()[0]!.querySelectorAll('.rp-hotkey-chip');
  const status = () => body.querySelector('.setting-item-description')!._text;
  return { rows, press, click, body, modal, getHotkeys, setting, saveShortcut, listeners, dismissed, filter, button, chips, status };
}

describe('hotkey reference dialog', () => {
  it('searches native assignments by physical key and hands editing to Obsidian', () => {
    const h = setup();
    h.click(h.body.querySelector('button')!);
    h.press('ControlLeft');
    expect(h.listeners.size).toBe(1);
    h.press('KeyG', { key: 'п', ctrlKey: true, shiftKey: true });
    expect(h.getHotkeys).toHaveBeenCalledWith('radiprotocol:run-protocol-inline');
    expect(h.rows()).toHaveLength(1);
    expect(h.rows()[0]!.querySelector('span')!._text).toBe('Run protocol');
    h.click(h.rows()[0]!.querySelector('button')!);
    expect(h.setting.openTabById).toHaveBeenCalledWith('hotkeys');
    expect(h.dismissed).toHaveBeenCalledOnce();
    expect(h.listeners.size).toBe(0);
  });

  it('filters by name, rejects a collision, updates a binding, and releases capture on close', async () => {
    const h = setup();
    h.filter('edit question');
    expect(h.rows()).toHaveLength(1);
    const change = () => h.click(h.chips()[0]!.querySelector('button')!);
    change();
    h.press('KeyS');
    expect(h.saveShortcut).not.toHaveBeenCalled();
    expect(h.status()).toContain('Skip the current question');
    change();
    h.press('KeyD', { key: 'в' });
    await Promise.resolve();
    expect(h.saveShortcut).toHaveBeenCalledExactlyOnceWith('edit', ['D']);
    expect(h.rows()[0]!.querySelector('kbd')!._text).toBe('D');
    change();
    h.modal.close();
    expect(h.listeners.size).toBe(0);
    expect(h.body.children).toHaveLength(0);
  });

  it('adds and removes individual aliases, rejects duplicates, and restores both defaults', async () => {
    const h = setup();
    h.filter('move item up');
    const labels = () => h.chips().map(chip => chip.querySelector('kbd')!._text);
    expect(labels()).toEqual(['Alt+Shift+↑', 'Alt+Shift+K']);
    h.click(h.button('+'));
    h.press('KeyK', { altKey: true, shiftKey: true });
    expect(h.status()).toContain('already assigned');
    expect(h.saveShortcut).not.toHaveBeenCalled();
    h.click(h.button('+'));
    h.press('KeyU', { ctrlKey: true });
    await Promise.resolve();
    expect(labels()).toEqual(['Alt+Shift+↑', 'Alt+Shift+K', 'Ctrl+U']);
    h.click(h.chips()[1]!.querySelectorAll('button')[1]!);
    await Promise.resolve();
    expect(labels()).toEqual(['Alt+Shift+↑', 'Ctrl+U']);
    h.click(h.button('Reset'));
    await Promise.resolve();
    expect(labels()).toEqual(['Alt+Shift+↑', 'Alt+Shift+K']);
    h.modal.close();
  });

  it('checks secondary bindings on reset and identifies the conflicting action even when filtered out', () => {
    const h = setup({ 'move-up': ['Alt+U'], 'add-block': ['Alt+Enter', 'Alt+Shift+K'] });
    h.filter('move item up');
    h.click(h.button('Reset'));
    expect(h.status()).toContain('Alt+Shift+K');
    expect(h.status()).toContain('Draft: add block');
    expect(h.saveShortcut).not.toHaveBeenCalled();
    h.modal.close();
  });

  it('shows native overlaps as warnings and leaves existing keys intact on save failure', async () => {
    const h = setup({ edit: 'D' });
    h.filter('edit question');
    h.click(h.button('+'));
    h.press('KeyG', { ctrlKey: true, shiftKey: true });
    await Promise.resolve();
    expect(h.rows()[0]!.querySelector('.rp-hotkey-warning')!._text).toContain('Run protocol');
    expect(h.saveShortcut).toHaveBeenCalledWith('edit', ['D', 'Ctrl+Shift+G']);
    h.saveShortcut.mockRejectedValueOnce(new Error('synthetic failure'));
    h.click(h.button('×'));
    await Promise.resolve();
    expect(h.chips()).toHaveLength(2);
    expect(h.status()).toContain('Could not save');
    h.modal.close();
  });

  it('allows unbinding the last key and cancelling an addition by clicking again or pressing Escape', async () => {
    const h = setup();
    h.filter('edit question');
    h.click(h.button('×'));
    await Promise.resolve();
    expect(h.saveShortcut).toHaveBeenCalledExactlyOnceWith('edit', []);
    expect(h.chips()).toHaveLength(0);
    h.click(h.button('+'));
    h.click(h.button('+'));
    expect(h.listeners.size).toBe(0);
    h.click(h.button('+'));
    h.press('Escape');
    expect(h.listeners.size).toBe(0);
    expect(h.saveShortcut).toHaveBeenCalledOnce();
    h.modal.close();
  });
});
