import type { RunnerKeyInput } from './keymap';

// Physical keys only: never store event.key from a text field in settings.
export const runnerDefaults = {
  back: ['Z'], redo: ['X'], skip: ['S'], 'focus-note': ['F'], edit: ['E'],
  'focus-conclusion': ['C'], 'insert-conclusion': ['V'], 'toggle-hints': ['H'], close: ['Esc'],
};
export const draftDefaults = {
  'previous-line': ['Alt+ArrowUp', 'Alt+K'], 'next-line': ['Alt+ArrowDown', 'Alt+J'],
  'move-up': ['Alt+Shift+ArrowUp', 'Alt+Shift+K'], 'move-down': ['Alt+Shift+ArrowDown', 'Alt+Shift+J'],
  'previous-block': ['Alt+PageUp'], 'next-block': ['Alt+PageDown'], 'add-block': ['Alt+Enter'],
};
export type RunnerShortcut = keyof typeof runnerDefaults;
export type DraftShortcut = keyof typeof draftDefaults;
export type Shortcut = RunnerShortcut | DraftShortcut;
// Old vaults store a single string. Arrays specify the exact set, including [] (unbound).
export type ShortcutOverrides = Partial<Record<Shortcut, string | string[]>>;
export const runnerActions = Object.keys(runnerDefaults) as RunnerShortcut[];
export const draftActions = Object.keys(draftDefaults) as DraftShortcut[];
export const defaults = { ...runnerDefaults, ...draftDefaults };

export function shortcutKeys(action: Shortcut, overrides?: ShortcutOverrides): string[] {
  const value = overrides?.[action];
  if (Array.isArray(value)) return value.filter(key => typeof key === 'string' && key.length > 0);
  const keys = defaults[action];
  if (typeof value === 'string' && value && value !== keys[0]) return [value];
  // Preserve pre-existing remaps that claimed a J/K alias before it became a default.
  const alias = keys[1];
  if (alias && draftActions.some(id => {
    const other = overrides?.[id];
    return Array.isArray(other) ? other.includes(alias) : other === alias;
  })) return keys.slice(0, 1);
  return keys;
}

export function isDefaultShortcut(action: Shortcut, keys: string[]): boolean {
  return keys.length === defaults[action].length && keys.every((key, index) => key === defaults[action][index]);
}

export function shortcutConflict(action: Shortcut, key: string, overrides?: ShortcutOverrides): Shortcut | undefined {
  const scope = action in draftDefaults ? draftActions : runnerActions;
  return scope.find(other => other !== action && shortcutKeys(other, overrides).includes(key));
}

export function chord(input: Omit<RunnerKeyInput, 'target'>): string {
  let key = input.code || input.key || '';
  if (!key || /^(?:Shift|Control|Alt|Meta)(?:Left|Right)?$/.test(key)) return '';
  key = key.replace(/^Key([A-Z])$/, '$1').replace(/^(Digit|Numpad)(\d)$/, '$2');
  if (/^[a-z]$/.test(key)) key = key.toUpperCase();
  if (key === 'Escape') key = 'Esc';
  if (key === ' ') key = 'Space';
  return [input.ctrlKey && 'Ctrl', input.metaKey && 'Meta', input.altKey && 'Alt', input.shiftKey && 'Shift', key]
    .filter(Boolean).join('+');
}

/** Do not shadow plain typing, numeric choices, native activation or legacy aliases. */
export function canBind(action: Shortcut, key: string, overrides?: ShortcutOverrides): boolean {
  const draft = action in draftDefaults;
  if (!/^(?:Ctrl\+)?(?:Meta\+)?(?:Alt\+)?(?:Shift\+)?(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4])|Arrow(?:Up|Down|Left|Right)|Page(?:Up|Down)|Esc|Enter)$/.test(key)) return false;
  if (draft) {
    if (!/^(Ctrl|Meta|Alt)\+/.test(key)) return false;
  } else {
    if (/^(Shift\+)?[1-9]$/.test(key) || (/\+Arrow(Left|Right)$/.test(key) && /^(Ctrl|Meta|Alt)\+/.test(key))) return false;
    if (key.endsWith('Enter') || (key === 'Esc' && action !== 'close')) return false;
  }
  return !shortcutConflict(action, key, overrides);
}
