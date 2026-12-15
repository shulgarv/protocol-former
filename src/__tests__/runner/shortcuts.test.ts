import { describe, expect, it } from 'vitest';
import { defaultT } from '../../i18n';
import { resolveRunnerKey, type RunnerKeyContext } from '../../runner/keymap';
import { canBind, chord, shortcutKeys } from '../../runner/shortcuts';
import { createKeyHints } from '../../runner/render/render-key-hints';
import { makeEl } from './runner-renderer-host-fixtures';
import { localShortcuts, matchesShortcut } from '../../views/shortcut-reference';

const ready: RunnerKeyContext = {
  mode: 'ready', optionCount: 1, canStepBack: false, canRedo: false, canEdit: true, canSkip: true,
  hasConclusionDraft: true, canInsertConclusion: false,
};

describe('local shortcut assignments', () => {
  it('uses the same physical chord for matching, dispatch and searching', () => {
    const event = { code: 'KeyD', key: 'в', ctrlKey: true, shiftKey: true };
    const overrides = { edit: chord(event) };
    expect(overrides.edit).toBe('Ctrl+Shift+D');
    expect(canBind('edit', overrides.edit)).toBe(true);
    expect(resolveRunnerKey(event, ready, overrides)).toEqual({ kind: 'edit' });
    expect(resolveRunnerKey({ code: 'KeyE' }, ready, overrides)).toBeNull();
    expect(resolveRunnerKey({ ...event, target: { tagName: 'INPUT' } }, ready, overrides)).toBeNull();
    expect(resolveRunnerKey(event, { mode: 'writing' }, overrides)).toBeNull();
    const rows = localShortcuts(defaultT, overrides);
    expect(rows.filter(row => matchesShortcut(row, 'edit QUESTION', chord(event))).map(row => row.action)).toEqual(['edit']);
    expect(rows.some(row => matchesShortcut(row, '', 'D'))).toBe(false);
    expect(rows.some(row => matchesShortcut(row, '', '9'))).toBe(true);
  });

  it('dispatches, displays and searches all alternatives, including a disabled action', () => {
    const overrides = { edit: ['E', 'Ctrl+U'], skip: [] };
    const event = { code: 'KeyU', key: 'г', ctrlKey: true };
    expect(resolveRunnerKey(event, ready, overrides)).toEqual({ kind: 'edit' });
    expect(resolveRunnerKey({ code: 'KeyE' }, ready, overrides)).toEqual({ kind: 'edit' });
    expect(resolveRunnerKey({ code: 'KeyS' }, ready, overrides)).toBeNull();
    expect(resolveRunnerKey({ ...event, target: { tagName: 'textarea' } }, ready, overrides)).toBeNull();
    expect(resolveRunnerKey(event, { mode: 'writing' }, overrides)).toBeNull();
    expect(canBind('skip', 'Ctrl+U', overrides)).toBe(false);
    expect(canBind('move-up', 'Ctrl+U', overrides)).toBe(true);
    expect(localShortcuts(defaultT, overrides).filter(row => matchesShortcut(row, '', 'Ctrl+U')).map(row => row.action)).toEqual(['edit']);
    const footer = makeEl();
    createKeyHints(footer as unknown as HTMLElement, defaultT)(ready, overrides);
    const hints = footer.querySelectorAll('kbd').map(el => el._text);
    expect(hints).toContain('E / Ctrl+U');
    expect(hints).not.toContain('S');
    expect(hints).not.toContain('');
  });

  it('keeps legacy aliases, but never silently adds them to explicit arrays', () => {
    expect(shortcutKeys('move-down', { 'move-down': 'Alt+Shift+ArrowDown' })).toEqual(['Alt+Shift+ArrowDown', 'Alt+Shift+J']);
    expect(shortcutKeys('move-down', { 'move-down': ['Alt+Shift+ArrowDown'] })).toEqual(['Alt+Shift+ArrowDown']);
    expect(shortcutKeys('move-down', { 'next-block': ['Ctrl+M', 'Alt+Shift+J'] })).toEqual(['Alt+Shift+ArrowDown']);
    expect(canBind('add-block', 'Alt+Enter')).toBe(true);
    expect(canBind('add-block', 'Enter')).toBe(false);
    expect(canBind('add-block', 'Shift+Enter')).toBe(false);
    expect(canBind('next-block', 'Alt+Enter')).toBe(false);
  });

  it('rejects duplicate and reserved keys and prevents draft navigation from consuming typing', () => {
    for (const key of ['C', '1', 'Backspace', 'Ctrl+Space', 'Alt+ArrowLeft', 'Esc', 'Tab']) {
      expect(canBind('edit', key)).toBe(false);
    }
    expect(canBind('next-block', 'D')).toBe(false);
    expect(canBind('next-block', 'Alt+Shift+J')).toBe(false);
    expect(canBind('next-block', 'Alt+PageDown')).toBe(true);
    const rows = localShortcuts(defaultT, { 'next-block': 'Alt+J', 'move-up': 'Ctrl+U' });
    expect(rows.filter(row => row.keys.includes('Alt+J')).map(row => row.action)).toEqual(['next-block']);
    expect(rows.some(row => row.keys.includes('Alt+Shift+K'))).toBe(false);
    expect(canBind('next-block', 'Alt+ArrowDown')).toBe(false);
    expect(canBind('next-block', 'Alt+D')).toBe(true);
    expect(canBind('skip', 'D', { edit: 'D' })).toBe(false);
    expect(canBind('skip', 'E', { edit: 'D' })).toBe(true);
  });
});
