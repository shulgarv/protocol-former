import { beforeEach, describe, expect, it, vi } from 'vitest';

import { WorkspaceLeaf } from 'obsidian';
import {
  PluginMenuView,
  PLUGIN_MENU_VIEW_TYPE,
} from '../../views/plugin-menu-view';
import { I18nService } from '../../i18n';
import enLocale from '../../i18n/locales/en.json';
import ruLocale from '../../i18n/locales/ru.json';

const executedCommandIds: string[] = [];

function createView(locale: 'en' | 'ru' = 'en', settings: { hiddenMenuCommands?: unknown } = {}): PluginMenuView {
  const app = {
    commands: {
      executeCommandById: (commandId: string) => {
        executedCommandIds.push(commandId);
      },
    },
  };
  const leaf = new (WorkspaceLeaf as unknown as new (app: unknown) => WorkspaceLeaf)(app);
  const plugin = { i18n: new I18nService(locale), settings };
  return new PluginMenuView(leaf, plugin as never);
}

describe('PluginMenuView', () => {
  beforeEach(() => {
    executedCommandIds.length = 0;
  });

  it('exposes a stable view type, display text, and icon', () => {
    const view = createView();
    expect(view.getViewType()).toBe(PLUGIN_MENU_VIEW_TYPE);
    expect(PLUGIN_MENU_VIEW_TYPE).toBe('radiprotocol-plugin-menu');
    expect(view.getDisplayText()).toBe('Protocol Former menu');
    expect(view.getIcon()).toBe('layout-list');
  });

  it('renders one labeled menu item per registered command', async () => {
    const view = createView();
    await view.onOpen();

    // The shared mock supports only simple selectors (.class / tag), so query
    // by class and assert the tag separately.
    const items = Array.from(view.contentEl.querySelectorAll('.rp-plugin-menu-item'));
    expect(items.length).toBe(8);
    expect(items.every((item) => item.tagName === 'BUTTON')).toBe(true);
    const labels = items.map(
      (item) => item.querySelector('.rp-plugin-menu-item-label')?.textContent,
    );
    expect(labels).toContain('Run protocol');
    expect(labels).toContain('Start from specific node');
    expect(labels).toContain('Open protocol editor');
    expect(labels).not.toContain('Open plugin menu');
  });

  it('dispatches the fully-qualified command id when an item is clicked', async () => {
    const view = createView();
    await view.onOpen();

    const items = Array.from(view.contentEl.querySelectorAll('.rp-plugin-menu-item'));
    const runItem = items.find(
      (item) => item.querySelector('.rp-plugin-menu-item-label')?.textContent === 'Run protocol',
    );
    expect(runItem).toBeDefined();
    (runItem as unknown as { click(): void }).click();
    expect(executedCommandIds).toEqual(['radiprotocol:run-protocol-inline']);
  });

  it('moves and wraps by physical key, skips hidden items and leaves Tab and modifiers native', async () => {
    const view = createView('ru', { hiddenMenuCommands: ['radiprotocol:start-from-node', 'missing', null] });
    await view.onOpen();
    const items = Array.from(view.contentEl.querySelectorAll<HTMLButtonElement>('.rp-plugin-menu-item'));
    const [first, hidden, third] = items;
    const last = items.at(-1)!;
    for (const item of items) item.focus = vi.fn();
    expect(hidden!.hidden).toBe(true);
    const key = (item: HTMLButtonElement, code: string, extra: object = {}) => {
      const preventDefault = vi.fn();
      item.dispatchEvent({ type: 'keydown', code, preventDefault, ...extra } as unknown as KeyboardEvent);
      return preventDefault;
    };
    expect(key(first!, 'KeyJ', { key: 'о' })).toHaveBeenCalledOnce();
    expect(third!.focus).toHaveBeenCalledOnce();
    expect(key(third!, 'KeyK', { key: 'л' })).toHaveBeenCalledOnce();
    expect(first!.focus).toHaveBeenCalledOnce();
    expect(key(first!, 'KeyK')).toHaveBeenCalledOnce();
    expect(last.focus).toHaveBeenCalledOnce();
    expect(key(first!, 'KeyH')).not.toHaveBeenCalled();
    vi.mocked(first!.focus).mockClear();
    expect(key(last, 'KeyJ')).toHaveBeenCalledOnce();
    expect(first!.focus).toHaveBeenCalledOnce();
    expect(hidden!.focus).not.toHaveBeenCalled();
    for (const [code, extra] of [['Tab', {}], ['Tab', { shiftKey: true }], ['Enter', {}],
      ['KeyJ', { ctrlKey: true }], ['KeyK', { defaultPrevented: true }], ['KeyK', { isComposing: true }]] as const) {
      expect(key(first!, code, extra)).not.toHaveBeenCalled();
    }
    expect(executedCommandIds).toEqual([]);
  });

  it('shows a recoverable empty state and updates an open menu without rebuilding buttons', async () => {
    const settings = { hiddenMenuCommands: ['radiprotocol:run-protocol-inline', 'radiprotocol:start-from-node',
      'radiprotocol:open-protocol-editor', 'radiprotocol:insert-snippet', 'radiprotocol:create-snippet',
      'radiprotocol:open-snippet-manager', 'radiprotocol:open-community-library', 'radiprotocol:export-protocol-as-library-package'] };
    const view = createView('en', settings);
    await view.onOpen();
    const items = () => Array.from(view.contentEl.querySelectorAll<HTMLButtonElement>('.rp-plugin-menu-item'));
    const initial = items();
    const empty = view.contentEl.querySelector<HTMLElement>('.rp-plugin-menu-empty')!;
    expect(initial.every(item => item.hidden)).toBe(true);
    expect(empty.hidden).toBe(false);
    settings.hiddenMenuCommands = [];
    view.updateMenuVisibility();
    expect(items().every((item, index) => !item.hidden && item === initial[index])).toBe(true);
    expect(empty.hidden).toBe(true);
  });

  it('renders localized labels in Russian', async () => {
    const view = createView('ru');
    await view.onOpen();

    expect(view.getDisplayText()).toBe('Меню Protocol Former');
    const labels = Array.from(
      view.contentEl.querySelectorAll('.rp-plugin-menu-item-label'),
    ).map((el) => el.textContent);
    expect(labels).toContain('Запустить протокол');
    expect(labels).toContain('Старт с конкретного узла');
  });

  it('clears the content element on close', async () => {
    const view = createView();
    await view.onOpen();
    expect(view.contentEl.querySelectorAll('button').length).toBeGreaterThan(0);
    await view.onClose();
    expect(view.contentEl.querySelectorAll('button').length).toBe(0);
  });

  it('keeps en/ru pluginMenu catalogs in parity', () => {
    const en = enLocale as unknown as Record<string, Record<string, string>>;
    const ru = ruLocale as unknown as Record<string, Record<string, string>>;
    expect(Object.keys(en.pluginMenu ?? {}).sort()).toEqual(Object.keys(ru.pluginMenu ?? {}).sort());
  });
});
