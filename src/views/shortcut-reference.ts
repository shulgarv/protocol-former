import type { Translator } from '../i18n';
import { draftActions, runnerActions, shortcutKeys, type Shortcut, type ShortcutOverrides } from '../runner/shortcuts';

export interface ShortcutRow {
  name: string;
  keys: string[];
  action?: Shortcut;
  commandId?: string;
}

export const shortcutLabels: Record<Shortcut, string> = {
  back: 'protocolRunner.hintBack', redo: 'protocolRunner.hintRedo', skip: 'hotkeys.skip',
  edit: 'runnerEdit.title', 'focus-note': 'hotkeys.input', 'focus-conclusion': 'hotkeys.draft',
  'insert-conclusion': 'runnerDraft.insert', 'toggle-hints': 'hotkeys.hints', close: 'hotkeys.close',
  'previous-line': 'hotkeys.previousLine', 'next-line': 'hotkeys.nextLine',
  'move-up': 'hotkeys.moveUp', 'move-down': 'hotkeys.moveDown',
  'previous-block': 'hotkeys.previousBlock', 'next-block': 'hotkeys.nextBlock', 'add-block': 'hotkeys.addBlock',
};

export function localShortcuts(t: Translator, overrides?: ShortcutOverrides): ShortcutRow[] {
  const digits = Array.from({ length: 9 }, (_, i) => String(i + 1));
  return [
    { name: t('protocolRunner.hintChoose'), keys: digits },
    ...[...runnerActions, ...draftActions].map(action => ({ name: t(shortcutLabels[action]), keys: shortcutKeys(action, overrides), action })),
    { name: t('settings.runnerKeyLegacyBack'), keys: ['Backspace', 'Ctrl+ArrowLeft', 'Alt+ArrowLeft', 'Meta+ArrowLeft'] },
    { name: t('settings.runnerKeyLegacyRedo'), keys: ['Ctrl+ArrowRight', 'Alt+ArrowRight', 'Meta+ArrowRight'] },
    { name: t('settings.runnerKeyConfirm'), keys: ['Ctrl+Space'] },
    { name: t('settings.runnerKeyOldConfirm'), keys: ['Shift+Enter'] },
    { name: t('settings.runnerKeyDraftEnter'), keys: ['Enter'] },
    { name: t('settings.runnerKeyDraftNewline'), keys: ['Shift+Enter'] },
    { name: t('hotkeys.return'), keys: ['Esc'] },
    { name: t('settings.runnerKeyTab'), keys: ['Tab', 'Shift+Tab'] },
    { name: t('settings.runnerKeyPicker'), keys: ['J', 'K', 'ArrowUp', 'ArrowDown', 'Tab', 'Shift+Tab', 'Enter'] },
    { name: t('hotkeys.menu'), keys: ['J', 'K', 'Tab', 'Shift+Tab', 'Enter', 'Space'] },
    { name: t('hotkeys.fill'), keys: [...digits, '0', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'] },
  ];
}

export function keyLabel(keys: string[]): string {
  return keys.join(' / ').replace('1 / 2 / 3 / 4 / 5 / 6 / 7 / 8 / 9', '1–9')
    .replace(/ArrowUp/g, '↑').replace(/ArrowDown/g, '↓').replace(/ArrowLeft/g, '←').replace(/ArrowRight/g, '→');
}

export function matchesShortcut(row: ShortcutRow, query: string, pressed: string): boolean {
  if (pressed && !row.keys.includes(pressed)) return false;
  const text = `${row.name} ${row.keys.join(' ')} ${keyLabel(row.keys)}`.toLowerCase();
  return query.toLowerCase().trim().split(/\s+/).every(word => text.includes(word));
}
