import { Modal, Notice, Platform, type App, type Hotkey } from 'obsidian';
import type RadiProtocolPlugin from '../main';
import { canBind, chord, defaults, type Shortcut } from '../runner/shortcuts';
import { keyLabel, localShortcuts, matchesShortcut, type ShortcutRow } from './shortcut-reference';

// The public API registers commands but does not expose vault hotkey overrides.
// Read defensively; delegate all global edits, conflicts and persistence to Obsidian.
interface NativeSettings {
  hotkeyManager?: { getHotkeys?(id: string): Hotkey[] | null; customKeys?: Record<string, Hotkey[]> };
  setting?: {
    open(): void;
    openTabById(id: string): void;
    activeTab?: { searchComponent?: { setValue(query: string): void; inputEl: HTMLInputElement } };
  };
}

function commandKeys(app: App, id: string): string[] {
  const manager = (app as NativeSettings).hotkeyManager;
  try {
    const keys = manager?.getHotkeys?.(id) ?? manager?.customKeys?.[id] ?? [];
    return keys.map(({ key, modifiers }) => chord({
      key,
      ctrlKey: modifiers.includes('Ctrl') || (!Platform.isMacOS && modifiers.includes('Mod')),
      metaKey: modifiers.includes('Meta') || (Platform.isMacOS && modifiers.includes('Mod')),
      altKey: modifiers.includes('Alt'), shiftKey: modifiers.includes('Shift'),
    }));
  } catch { return []; }
}

export class HotkeysModal extends Modal {
  private recording: Shortcut | 'search' | null = null;
  private pressed = '';
  private saving = false;
  private search!: HTMLInputElement;
  private record!: HTMLButtonElement;
  private status!: HTMLElement;
  private list!: HTMLElement;
  private openNow = false;

  constructor(private readonly plugin: RadiProtocolPlugin, private readonly onDismiss: () => void) { super(plugin.app); }

  onOpen(): void {
    this.openNow = true;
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

  private listen(target: Shortcut | 'search'): void {
    if (this.saving) return;
    if (this.recording === target) { this.render(target); return; }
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
    } else if (key === 'Esc') this.render(target);
    else void this.assign(target, key);
  };

  private async assign(action: Shortcut, key: string): Promise<void> {
    this.stop();
    if (this.saving) return;
    if (!canBind(action, key, this.plugin.settings.runnerShortcuts)) {
      this.status.setText(this.plugin.i18n.t('hotkeys.conflict'));
      return;
    }
    this.saving = true;
    try {
      await this.plugin.saveShortcut(action, key);
      if (this.openNow) {
        if (this.pressed) this.pressed = key;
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
        row.createEl('kbd', { text: keyLabel(keys) || '—' });
        if (action) {
          const change = row.createEl('button', { text: t('hotkeys.change'), attr: { 'aria-label': `${t('hotkeys.change')}: ${name}` } });
          change.addEventListener('click', () => this.listen(action));
          if (focus === action) focusButton = change;
          if (keys[0] !== defaults[action]) {
            row.createEl('button', { text: t('hotkeys.reset') }).addEventListener('click', () => { void this.assign(action, defaults[action]); });
          }
        } else if (commandId) {
          row.createEl('button', { text: t('hotkeys.native') }).addEventListener('click', () => this.editCommand(name));
        }
      }
    };
    group(t('hotkeys.local'), localShortcuts(t, this.plugin.settings.runnerShortcuts));
    group(t('hotkeys.global'), this.plugin.commandNames.map(({ id, name }) => ({
      name, commandId: id, keys: commandKeys(this.app, `${this.plugin.manifest.id}:${id}`),
    })));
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
