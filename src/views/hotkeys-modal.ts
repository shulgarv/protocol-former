import { Modal, Notice, Platform, type App, type Command, type Hotkey } from 'obsidian';
import type RadiProtocolPlugin from '../main';
import { canBind, chord, defaults, isDefaultShortcut, shortcutConflict, shortcutKeys, type Shortcut } from '../runner/shortcuts';
import { keyLabel, localShortcuts, matchesShortcut, shortcutLabels, type ShortcutRow } from './shortcut-reference';

// Native hotkeys are read-only and best effort. Obsidian owns global edits and persistence.
interface NativeSettings {
  commands?: { listCommands?(): Command[] };
  hotkeyManager?: {
    getHotkeys?(id: string): Hotkey[] | null;
    customKeys?: Record<string, Hotkey[]>;
    defaultKeys?: Record<string, Hotkey[]>;
  };
  setting?: {
    open(): void;
    openTabById(id: string): void;
    activeTab?: { searchComponent?: { setValue(query: string): void; inputEl: HTMLInputElement } };
  };
}

function commandKeys(app: App, id: string, fallback: Hotkey[] = []): string[] {
  const manager = (app as NativeSettings).hotkeyManager;
  try {
    const keys = manager?.getHotkeys?.(id) ?? manager?.customKeys?.[id] ?? manager?.defaultKeys?.[id] ?? fallback;
    return keys.map(({ key, modifiers }) => chord({
      key,
      ctrlKey: modifiers.includes('Ctrl') || (!Platform.isMacOS && modifiers.includes('Mod')),
      metaKey: modifiers.includes('Meta') || (Platform.isMacOS && modifiers.includes('Mod')),
      altKey: modifiers.includes('Alt'), shiftKey: modifiers.includes('Shift'),
    }));
  } catch { return []; }
}

type Recording = 'search' | { action: Shortcut; replace?: string };

export class HotkeysModal extends Modal {
  private recording: Recording | null = null;
  private pressed = '';
  private saving = false;
  private search!: HTMLInputElement;
  private record!: HTMLButtonElement;
  private status!: HTMLElement;
  private list!: HTMLElement;
  private openNow = false;
  private globalRows: ShortcutRow[] = [];
  private readonly nativeNames = new Map<string, string[]>();

  constructor(private readonly plugin: RadiProtocolPlugin, private readonly onDismiss: () => void,
    private readonly onChange?: () => void) { super(plugin.app); }

  onOpen(): void {
    this.openNow = true;
    this.readNativeKeys();
    const t = this.plugin.i18n.t.bind(this.plugin.i18n);
    this.titleEl.setText(t('hotkeys.title'));
    this.modalEl.addClass('rp-hotkeys');
    const controls = this.contentEl.createDiv({ cls: 'rp-hotkey-controls' });
    this.search = controls.createEl('input', { type: 'search', attr: { placeholder: t('hotkeys.search'), 'aria-label': t('hotkeys.search') } });
    this.search.addEventListener('input', () => { this.pressed = ''; this.render(); });
    this.search.addEventListener('focus', () => { if (this.recording) this.render(); });
    this.record = controls.createEl('button');
    this.record.addEventListener('click', () => {
      if (this.pressed) { this.pressed = ''; this.render(); }
      else this.listen('search');
    });
    this.status = this.contentEl.createDiv({ cls: 'setting-item-description', attr: { role: 'status' } });
    this.list = this.contentEl.createDiv({ cls: 'rp-hotkey-list' });
    this.render();
    this.search.focus();
  }

  private readNativeKeys(): void {
    const prefix = `${this.plugin.manifest.id}:`;
    const commands = new Map<string, Command>();
    try {
      for (const command of (this.app as NativeSettings).commands?.listCommands?.() ?? []) commands.set(command.id, command);
    } catch { /* Older hosts may not expose the command list. */ }
    this.globalRows = this.plugin.commandNames.map(({ id, name }) => {
      const fullId = prefix + id;
      const keys = commandKeys(this.app, fullId, commands.get(fullId)?.hotkeys);
      commands.delete(fullId);
      return { name, commandId: id, keys };
    });
    this.nativeNames.clear();
    const index = (name: string, keys: string[]) => {
      for (const key of keys) this.nativeNames.set(key, [...this.nativeNames.get(key) ?? [], name]);
    };
    for (const row of this.globalRows) index(row.name, row.keys);
    for (const { id, name, hotkeys } of commands.values()) index(name, commandKeys(this.app, id, hotkeys));
  }

  private listen(target: Recording): void {
    if (this.saving) return;
    if (this.recording === target) { this.render(target === 'search' ? target : target.action); return; }
    this.recording = target;
    this.status.setText(this.plugin.i18n.t('hotkeys.press'));
    this.contentEl.ownerDocument.defaultView?.addEventListener('keydown', this.capture, true);
  }

  private stop(): void {
    this.recording = null;
    this.contentEl.ownerDocument.defaultView?.removeEventListener('keydown', this.capture, true);
  }

  private readonly capture = (event: KeyboardEvent): void => {
    const target = this.recording;
    if (!target || event.isComposing || event.keyCode === 229) return;
    if (!this.contentEl.contains(event.target as Node)) { this.stop(); return; }
    event.preventDefault();
    event.stopImmediatePropagation();
    const key = chord(event);
    if (!key || event.repeat) return;
    this.stop();
    if (target === 'search') {
      this.pressed = key;
      this.search.value = '';
      this.render('search');
    } else if (key === 'Esc') this.render(target.action);
    else {
      const { action, replace } = target;
      const keys = shortcutKeys(action, this.plugin.settings.runnerShortcuts);
      if (key === replace) { this.render(action); return; }
      if (keys.includes(key)) {
        this.status.setText(this.plugin.i18n.t('hotkeys.duplicate', { key: keyLabel([key]) }));
        return;
      }
      void this.assign(action, replace ? keys.map(k => k === replace ? key : k) : [...keys, key], key);
    }
  };

  private conflict(action: Shortcut, key: string): string {
    const other = shortcutConflict(action, key, this.plugin.settings.runnerShortcuts);
    const t = this.plugin.i18n.t.bind(this.plugin.i18n);
    return other ? t('hotkeys.conflict', { key: keyLabel([key]), name: t(shortcutLabels[other]) }) : '';
  }

  private async assign(action: Shortcut, keys: string[], pressed?: string): Promise<void> {
    this.stop();
    if (this.saving) return;
    const overrides = this.plugin.settings.runnerShortcuts;
    const current = shortcutKeys(action, overrides);
    for (const key of keys) {
      // Allow removal even when another pre-existing binding is in conflict.
      if (!current.includes(key) && !canBind(action, key, overrides)) {
        this.status.setText(this.conflict(action, key) || this.plugin.i18n.t('hotkeys.unavailable'));
        return;
      }
    }
    this.saving = true;
    try {
      await this.plugin.saveShortcut(action, keys);
      this.onChange?.();
      if (this.openNow) {
        if (this.pressed) this.pressed = pressed ?? '';
        this.render(action);
      }
    } catch {
      if (this.openNow) this.status.setText(this.plugin.i18n.t('hotkeys.failed'));
    } finally { this.saving = false; }
  }

  private editCommand(name: string): void {
    const settings = (this.app as NativeSettings).setting;
    this.close();
    try {
      if (settings) {
        settings.open();
        settings.openTabById('hotkeys');
        const search = settings.activeTab?.searchComponent;
        search?.setValue(name);
        search?.inputEl.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
    } catch { /* Older versions may not support deep linking. */ }
    new Notice(this.plugin.i18n.t('hotkeys.nativeFallback', { name }));
  }

  private renderBindings(row: HTMLElement, action: Shortcut, name: string, keys: string[]): HTMLButtonElement {
    const t = this.plugin.i18n.t.bind(this.plugin.i18n);
    const warnings: string[] = [];
    const listenButton = (parent: HTMLElement, label: string, target: Recording) => {
      const button = parent.createEl('button', { attr: { 'aria-label': label, title: label } });
      button.addEventListener('click', () => this.listen(target));
      return button;
    };
    for (const key of keys) {
      const label = keyLabel([key]);
      const chip = row.createDiv({ cls: 'rp-hotkey-chip' });
      const change = listenButton(chip, `${t('hotkeys.change')}: ${name} (${label})`, { action, replace: key });
      change.createEl('kbd', { text: label });
      const remove = `${t('hotkeys.remove')}: ${name} (${label})`;
      chip.createEl('button', { text: '×', attr: { 'aria-label': remove, title: remove } })
        .addEventListener('click', () => { void this.assign(action, keys.filter(k => k !== key)); });
      const conflict = this.conflict(action, key);
      if (conflict) warnings.push(conflict);
      const native = this.nativeNames.get(key);
      if (native) warnings.push(t('hotkeys.nativeConflict', { key: label, name: native.join(', ') }));
    }
    const add = listenButton(row, `${t('hotkeys.add')}: ${name}`, { action });
    add.setText('+');
    if (!isDefaultShortcut(action, keys)) {
      row.createEl('button', { text: t('hotkeys.reset'), attr: { 'aria-label': `${t('hotkeys.reset')}: ${name}` } })
        .addEventListener('click', () => { void this.assign(action, defaults[action]); });
    }
    for (const text of warnings) row.createDiv({ cls: 'rp-hotkey-warning', text });
    return add;
  }

  private render(focus?: Shortcut | 'search'): void {
    this.stop();
    const t = this.plugin.i18n.t.bind(this.plugin.i18n);
    this.record.setText(this.pressed ? `${keyLabel([this.pressed])} ×` : t('hotkeys.byKey'));
    this.status.setText(t('hotkeys.help'));
    this.list.empty();
    let focusButton: HTMLButtonElement = this.record;
    const group = (title: string, rows: ShortcutRow[]) => {
      const matches = rows.filter(row => matchesShortcut(row, this.search.value, this.pressed));
      if (!matches.length) return;
      this.list.createEl('h4', { text: title });
      for (const { name, action, commandId, keys } of matches) {
        const row = this.list.createDiv({ cls: 'rp-hotkey-row' });
        row.createSpan({ text: name });
        if (action) {
          const add = this.renderBindings(row, action, name, keys);
          if (focus === action) focusButton = add;
        } else {
          row.createEl('kbd', { text: keyLabel(keys) || '—' });
          if (commandId) row.createEl('button', { text: t('hotkeys.native') }).addEventListener('click', () => this.editCommand(name));
        }
      }
    };
    group(t('hotkeys.local'), localShortcuts(t, this.plugin.settings.runnerShortcuts));
    group(t('hotkeys.global'), this.globalRows);
    if (!this.list.children.length) this.list.createEl('p', { text: t('hotkeys.empty') });
    if (focus) focusButton.focus();
  }

  onClose(): void {
    this.stop();
    this.openNow = false;
    this.contentEl.empty();
    this.onDismiss();
  }
}
