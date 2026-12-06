// views/plugin-menu-view.ts
// Persistent right-sidebar plugin menu. Lists the plugin's primary commands so
// they can be invoked directly without the command palette. The view holds no
// session state: every item dispatches the corresponding registered command via
// app.commands.executeCommandById, so behavior stays identical to the palette.
import { ItemView, WorkspaceLeaf, setIcon } from 'obsidian';
import type RadiProtocolPlugin from '../main';
import { applyButtonScale } from '../settings';
import { getHiddenMenuCommands, PLUGIN_MENU_ACTIONS, type PluginMenuCommandId } from './plugin-menu-actions';

export const PLUGIN_MENU_VIEW_TYPE = 'radiprotocol-plugin-menu';

/**
 * Minimal typed surface of the Obsidian command registry. The public typings
 * (obsidian 1.12.x) do not expose `commands` on `App`, so the view casts once
 * through this contract instead of leaking an untyped `any` at the call site.
 */
interface CommandRegistry {
  executeCommandById(commandId: string): void;
}


/**
 * Persistent right-sidebar menu shell. Unlike the transient sidebar runner,
 * this view is durable workspace state: main.ts registers it before
 * onLayoutReady and never detaches it on unload, so Obsidian restores the leaf
 * across restarts by itself.
 */
export class PluginMenuView extends ItemView {
  private readonly plugin: RadiProtocolPlugin;
  private readonly items = new Map<PluginMenuCommandId, HTMLButtonElement>();
  private emptyEl: HTMLElement | null = null;

  constructor(leaf: WorkspaceLeaf, plugin: RadiProtocolPlugin) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return PLUGIN_MENU_VIEW_TYPE;
  }

  getDisplayText(): string {
    return this.plugin.i18n.t('pluginMenu.title');
  }

  getIcon(): string {
    return 'layout-list';
  }

  focusForKeyboard(): void {
    (this.visibleItems()[0] ?? this.emptyEl)?.focus();
  }

  updateButtonScale(value = this.plugin.settings.menuButtonScale): void {
    applyButtonScale(this.contentEl, value);
  }

  updateMenuVisibility(): void {
    const hidden = new Set(getHiddenMenuCommands(this.plugin.settings.hiddenMenuCommands));
    const focused = this.contentEl.ownerDocument?.activeElement;
    for (const [command, item] of this.items) item.hidden = hidden.has(command);
    if (this.emptyEl) this.emptyEl.hidden = this.visibleItems().length !== 0;
    // Keep Settings (or the editor) focused. Move focus only if the focused
    // menu item or empty state just became invisible.
    if ((this.emptyEl?.hidden && focused === this.emptyEl)
      || Array.from(this.items.values()).some(item => item === focused && item.hidden)) this.focusForKeyboard();
  }

  private visibleItems(): HTMLButtonElement[] {
    return Array.from(this.items.values()).filter(item => !item.hidden);
  }

  private moveFocus(event: KeyboardEvent, from: HTMLButtonElement): void {
    // Tab/Shift+Tab retain native order and can leave the sidebar. The letter
    // aliases only apply to menu buttons and use physical keys like the runner.
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const step = event.code === 'KeyJ' ? 1 : event.code === 'KeyH' ? -1 : 0;
    if (!step) return;
    const items = this.visibleItems();
    const index = items.indexOf(from);
    if (index < 0) return;
    event.preventDefault();
    items[(index + step + items.length) % items.length]?.focus();
  }

  async onOpen(): Promise<void> {
    const t = this.plugin.i18n.t.bind(this.plugin.i18n);
    this.contentEl.empty();
    this.items.clear();
    this.contentEl.addClass('rp-plugin-menu-view');
    this.updateButtonScale();

    const header = this.contentEl.createDiv({ cls: 'rp-plugin-menu-header' });
    header.createEl('h3', { text: t('pluginMenu.title') });

    const list = this.contentEl.createDiv({ cls: 'rp-plugin-menu-list' });
    for (const action of PLUGIN_MENU_ACTIONS) {
      // No aria-label: the visible label already carries the same text, and
      // Obsidian surfaces aria-label as a hover tooltip — pure duplication.
      const item = list.createEl('button', {
        cls: 'rp-plugin-menu-item',
        attr: { type: 'button' },
      });
      const iconEl = item.createEl('span', { cls: 'rp-plugin-menu-item-icon' });
      setIcon(iconEl, action.icon);
      item.createEl('span', { cls: 'rp-plugin-menu-item-label', text: t(action.labelKey) });
      this.items.set(action.commandId, item);
      item.addEventListener('keydown', (event) => this.moveFocus(event, item));
      item.addEventListener('click', () => {
        (this.app as unknown as { commands: CommandRegistry }).commands.executeCommandById(action.commandId);
      });
    }
    this.emptyEl = list.createEl('p', {
      cls: 'rp-plugin-menu-empty', attr: { tabindex: '-1' }, text: t('pluginMenu.empty'),
    });
    this.updateMenuVisibility();
  }

  async onClose(): Promise<void> {
    this.contentEl.removeClass('rp-plugin-menu-view');
    this.contentEl.empty();
    this.items.clear();
    this.emptyEl = null;
  }
}
