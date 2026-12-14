import { describe, expect, it, vi } from 'vitest';
import type RadiProtocolPlugin from '../../main';
import { I18nService } from '../../i18n';
import { HotkeysModal } from '../../views/hotkeys-modal';
import type { MockEl } from '../runner/runner-renderer-host-fixtures';

vi.mock('obsidian', async () => ({
  ...(await import('../runner/runner-renderer-host-fixtures')).createObsidianModuleMock(),
  Platform: { isMacOS: false },
}));

function setup() {
  const listeners = new Set<(event: KeyboardEvent) => void>();
  const settings = { runnerShortcuts: {} };
  const saveShortcut = vi.fn(async (action: string, key: string) => {
    settings.runnerShortcuts = { [action]: key };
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
  return { rows, press, click, body, modal, getHotkeys, setting, saveShortcut, listeners, dismissed };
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
    const search = h.body.querySelector('input')!;
    search.value = 'edit question';
    search.dispatchEvent({ type: 'input' });
    expect(h.rows()).toHaveLength(1);
    const change = () => h.click(h.rows()[0]!.querySelector('button')!);
    change();
    h.press('KeyS');
    expect(h.saveShortcut).not.toHaveBeenCalled();
    change();
    h.press('KeyD', { key: 'в' });
    await Promise.resolve();
    expect(h.saveShortcut).toHaveBeenCalledExactlyOnceWith('edit', 'D');
    expect(h.rows()[0]!.querySelector('kbd')!._text).toBe('D');
    change();
    h.modal.close();
    expect(h.listeners.size).toBe(0);
    expect(h.body.children).toHaveLength(0);
  });
});
