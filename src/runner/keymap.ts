// runner/keymap.ts
// Pure, DOM-free resolver for the runner's left-hand keyboard model.
//
// The shells, the host, and the renderers used to own separate listeners
// (shell Esc, host Ctrl/Alt+arrows, renderer Shift+Enter), so the key contract
// could not be read in one place. This module is the single source of truth: it
// maps a keyboard event plus an availability snapshot to at most one action and
// knows nothing about rendering, focus, or the Obsidian API.
//
// Matching rules:
//   * Letters and digits match on `code` (layout independent: the Russian layout
//     reports `key: "я"` for the physical Z key).
//   * Every mapped key bails out while an IME composition is active.
//   * Plain keys never fire from a text-entry target; fields keep native meaning.
//   * Only legacy arrow aliases and explicitly configured shortcuts use modifiers.
//   * Unavailable actions resolve to `null`, so callers neither act nor call
//     preventDefault().
//   * Ctrl+Space is the one chord that still resolves from a text-entry target:
//     it submits the focused free-text field and must not insert a character.

import { chord, runnerActions, shortcut, type RunnerShortcut, type ShortcutOverrides } from './shortcuts';

/** Writes suspend all shortcuts except a protected request to close. */
export type RunnerKeyContext = ReadyKeys | { mode: 'writing' | 'recovery' };

interface ReadyKeys {
  mode: 'ready';
  /** Number of keyboard-selectable options (answers, branches, loop edges). */
  optionCount: number;
  canStepBack: boolean;
  canRedo: boolean;
  canSkip: boolean;
  canEdit?: boolean;
  /** At least one free-text answer is currently projected. */
  hasFreeTextOption: boolean;
  /** The conclusion draft exists for this session. */
  hasConclusionDraft: boolean;
  /** The draft has uninserted text and the current step permits insertion. */
  canInsertConclusion: boolean;
}

/** Subset of KeyboardEvent the resolver needs (kept DOM-free for tests). */
export interface RunnerKeyInput {
  code?: string;
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  keyCode?: number;
  /** Event target, when it is a DOM element; only shape is inspected. */
  target?: { tagName?: string; isContentEditable?: boolean } | null;
}

export type RunnerKeyAction =
  | { kind: 'choose-option'; index: number }
  | { kind: 'back' }
  | { kind: 'redo' }
  | { kind: 'skip' }
  | { kind: 'edit' }
  | { kind: 'focus-free-text' }
  | { kind: 'submit-free-text' }
  | { kind: 'focus-conclusion' }
  | { kind: 'insert-conclusion' }
  | { kind: 'toggle-hints' }
  | { kind: 'close' };

const DIGIT_CODE_RE = /^(?:Digit|Numpad)([1-9])$/;
const ASCII_LETTER_RE = /^[a-zA-Z]$/;
const ASCII_DIGIT_RE = /^[1-9]$/;

/** Text-entry targets keep every plain key for themselves. */
export function isTextEntryTarget(target: RunnerKeyInput['target']): boolean {
  if (target === null || target === undefined) return false;
  const tag = target.tagName?.toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable === true;
}

/** Falls back to `key` when a synthetic event supplies no `code`. */
function resolveCode(input: RunnerKeyInput): string {
  if (input.code !== undefined && input.code !== '') return input.code;
  const key = input.key ?? '';
  if (ASCII_LETTER_RE.test(key)) return `Key${key.toUpperCase()}`;
  if (ASCII_DIGIT_RE.test(key)) return `Digit${key}`;
  return key;
}

/**
 * Ctrl+Space — the one-hand "confirm / insert / submit" chord.
 *
 * Shared by the runner's free-text fields and the snippet fill-in modal so both
 * places answer to the same muscle memory. Chosen because it keeps plain Enter
 * (newline) and Shift+Enter (legacy confirm) free, does not insert a character,
 * and matches on `code`, so the Russian layout behaves the same.
 *
 * Deliberately stricter than the legacy arrow aliases: an extra Meta or Alt
 * makes the chord inert instead of guessing what the user meant.
 */
export function isConfirmChord(
  input: Pick<
    RunnerKeyInput,
    'code' | 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'isComposing' | 'keyCode'
  >,
): boolean {
  if (input.isComposing === true || input.keyCode === 229) return false;
  if (input.ctrlKey !== true || input.metaKey === true || input.altKey === true) return false;
  return input.code === 'Space' || input.key === ' ';
}

function hasNavigationModifier(input: RunnerKeyInput): boolean {
  return input.ctrlKey === true || input.metaKey === true || input.altKey === true;
}

function resolveArrow(code: string, context: ReadyKeys): RunnerKeyAction | null {
  if (code === 'ArrowLeft') {
    return context.canStepBack ? { kind: 'back' } : null;
  }
  if (code === 'ArrowRight') {
    return context.canRedo ? { kind: 'redo' } : null;
  }
  return null;
}

export function actionAvailable(kind: RunnerShortcut, context: RunnerKeyContext): boolean {
  if (kind === 'close') return true;
  if (context.mode !== 'ready') return false;
  switch (kind) {
    case 'back': return context.canStepBack;
    case 'redo': return context.canRedo;
    case 'skip': return context.canSkip;
    case 'edit': return context.canEdit === true;
    case 'focus-free-text': return context.hasFreeTextOption;
    case 'focus-conclusion': return context.hasConclusionDraft;
    case 'insert-conclusion': return context.canInsertConclusion;
    case 'toggle-hints': return true;
  }
}

/**
 * Resolves one keyboard event to one runner action.
 * Returns `null` when the key is unrelated, unavailable, or must stay native.
 */
export function resolveRunnerKey(
  input: RunnerKeyInput,
  context: RunnerKeyContext,
  overrides?: ShortcutOverrides,
): RunnerKeyAction | null {
  if (input.isComposing === true || input.keyCode === 229) return null;

  const code = resolveCode(input);
  const modified = hasNavigationModifier(input);
  if (!isTextEntryTarget(input.target)) {
    const key = chord(input);
    const match = (value: string) => runnerActions.find(action => shortcut(action, overrides) === value);
    const kind = match(key) ?? (/^Shift\+[A-Z]$/.test(key) ? match(key.slice(6)) : undefined);
    if (kind) return actionAvailable(kind, context) ? { kind } : null;
  }
  if (context.mode !== 'ready') return null;

  // Resolved before the text-entry guard: the chord is only useful while the
  // caret is inside a field, and the host picks the field from the event target.
  if (isConfirmChord(input)) {
    return context.hasFreeTextOption ? { kind: 'submit-free-text' } : null;
  }

  if (isTextEntryTarget(input.target)) return null;

  if (modified) {
    // Legacy aliases: Ctrl/Alt/Mod + arrows.
    return resolveArrow(code, context);
  }

  const digit = DIGIT_CODE_RE.exec(code);
  if (digit !== null) {
    const index = Number(digit[1]);
    return index <= context.optionCount ? { kind: 'choose-option', index } : null;
  }

  if (code === 'Backspace') {
    return context.canStepBack ? { kind: 'back' } : null;
  }

  return null;
}

/** Stable identifier for tests and debug tooling. */
export function runnerKeyActionId(action: RunnerKeyAction): string {
  return action.kind === 'choose-option'
    ? `${action.kind}:${action.index}`
    : action.kind;
}
