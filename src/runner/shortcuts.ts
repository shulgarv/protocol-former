import type { RunnerKeyInput } from './keymap';

// Physical keys only: never store event.key from a text field in settings.
export const runnerDefaults = {
  back: 'Z', redo: 'X', skip: 'S', 'focus-free-text': 'F', edit: 'E',
  'focus-conclusion': 'C', 'insert-conclusion': 'V', 'toggle-hints': 'H', close: 'Esc',
};
export const draftDefaults = {
  'previous-line': 'Alt+ArrowUp', 'next-line': 'Alt+ArrowDown',
  'move-up': 'Alt+Shift+ArrowUp', 'move-down': 'Alt+Shift+ArrowDown',
  'previous-block': 'Alt+PageUp', 'next-block': 'Alt+PageDown',
};
export type RunnerShortcut = keyof typeof runnerDefaults;
export type DraftShortcut = keyof typeof draftDefaults;
export type Shortcut = RunnerShortcut | DraftShortcut;
export type ShortcutOverrides = Partial<Record<Shortcut, string>>;
export const runnerActions = Object.keys(runnerDefaults) as RunnerShortcut[];
export const draftActions = Object.keys(draftDefaults) as DraftShortcut[];
export const defaults = { ...runnerDefaults, ...draftDefaults };

export function shortcut(action: Shortcut, overrides?: ShortcutOverrides): string {
  const value = overrides?.[action];
  return typeof value === 'string' && value ? value : defaults[action];
}

const vimKeys: Partial<Record<Shortcut, string>> = {
  'previous-line': 'Alt+K', 'next-line': 'Alt+J',
  'move-up': 'Alt+Shift+K', 'move-down': 'Alt+Shift+J',
};

/** Existing explicit bindings take precedence over new default aliases. */
export function shortcutKeys(action: Shortcut, overrides?: ShortcutOverrides): string[] {
  const primary = shortcut(action, overrides);
  const alias = vimKeys[action];
  if (!alias || primary !== defaults[action] || draftActions.some(id => shortcut(id, overrides) === alias)) return [primary];
  return [primary, alias];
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
  if (!/^(?:Ctrl\+)?(?:Meta\+)?(?:Alt\+)?(?:Shift\+)?(?:[A-Z0-9]|F(?:[1-9]|1\d|2[0-4])|Arrow(?:Up|Down|Left|Right)|Page(?:Up|Down)|Esc)$/.test(key)) return false;
  if (draft) {
    if (!/^(Ctrl|Meta|Alt)\+/.test(key)) return false;
  } else {
    if (/^(Shift\+)?[1-9]$/.test(key) || (/\+Arrow(Left|Right)$/.test(key) && /^(Ctrl|Meta|Alt)\+/.test(key))) return false;
    if (key === 'Esc' && action !== 'close') return false;
  }
  return !(draft ? draftActions : runnerActions).some(other => other !== action && shortcutKeys(other, overrides).includes(key));
}
