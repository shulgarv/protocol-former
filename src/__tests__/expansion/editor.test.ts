import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EditorSelection, EditorState, type TransactionSpec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { resetTextExpansionConfig, setTextExpansionConfig } from '../../expansion/config';
import { textExpansionExtension } from '../../expansion/editor';

// Exercise the real CodeMirror facets and transactions without a browser. The
// native host check covers keyboard dispatch and interaction with Obsidian.
function makeEditor(doc = '', anchor = doc.length) {
  let state = EditorState.create({ doc, selection: { anchor }, extensions: [
    EditorState.allowMultipleSelections.of(true), textExpansionExtension(),
  ] });
  const dispatch = (spec: TransactionSpec): void => { state = state.update(spec).state; };
  const mock = {
    get state() { return state; },
    compositionStarted: false,
    dispatch,
  };
  const view = mock as unknown as EditorView;
  return {
    get state() { return state; },
    get text() { return state.doc.toString(); },
    get caret() { return state.selection.main.head; },
    dispatch,
    startComposition() { mock.compositionStarted = true; },
    type(text: string) {
      const { from, to } = state.selection.main;
      if (!state.facet(EditorView.inputHandler).some((handler) => handler(view, from, to, text, () => state.update()))) {
        dispatch({ changes: { from, to, insert: text }, selection: { anchor: from + text.length }, userEvent: 'input.type' });
      }
    },
    backspace() {
      return state.facet(keymap).flat().find((binding) => binding.key === 'Backspace')?.run?.(view) ?? false;
    },
  };
}

beforeEach(() => {
  setTextExpansionConfig({ enabled: true, inEditor: true, autoRules: [
    { trigger: 'ху', replacement: 'HU' },
    { trigger: ';form', replacement: 'first$end$$nl$last' },
  ] });
});
afterEach(resetTextExpansionConfig);

describe('editor expansion — Backspace', () => {
  it('restores the whole trigger including the last character consumed by CodeMirror', () => {
    const editor = makeEditor('до после', 3);
    editor.type('х');
    editor.type('у');
    expect(editor.text).toBe('до HUпосле');
    expect(editor.backspace()).toBe(true);
    expect(editor.text).toBe('до хупосле');
    expect(editor.caret).toBe(5);
    expect(editor.backspace()).toBe(false);
    editor.type('ж');
    editor.type('е');
    expect(editor.text).toBe('до хужепосле');
  });

  it('restores a multiline replacement from an internal caret and keeps the rest of the same input', () => {
    const editor = makeEditor('!', 0);
    editor.type('до ;form');
    expect(editor.text).toBe('до first\nlast!');
    expect(editor.caret).toBe(8);
    expect(editor.backspace()).toBe(true);
    expect(editor.text).toBe('до ;form!');
    expect(editor.caret).toBe(8);
  });

  it('keeps only the latest replacement and does not share state across editors', () => {
    const editor = makeEditor();
    const other = makeEditor('HU');
    editor.type('ху');
    editor.type('ху');
    expect(other.backspace()).toBe(false);
    expect(editor.backspace()).toBe(true);
    expect(editor.text).toBe('HUху');
    expect(editor.backspace()).toBe(false);
  });

  it.each(['edit', 'selection', 'multiple cursors', 'composition', 'disabled'])(
    'leaves regular Backspace handling alone after %s', (action) => {
      const editor = makeEditor();
      editor.type('ху');
      if (action === 'edit') editor.dispatch({ changes: { from: 2, insert: '!' } });
      if (action === 'selection') {
        editor.dispatch({ selection: { anchor: 1 } });
        editor.dispatch({ selection: { anchor: 2 } });
      }
      if (action === 'multiple cursors') {
        editor.dispatch({ selection: EditorSelection.create([EditorSelection.cursor(0), EditorSelection.cursor(2)], 1) });
      }
      if (action === 'composition') editor.startComposition();
      if (action === 'disabled') setTextExpansionConfig({ inEditor: false });
      expect(editor.backspace()).toBe(false);
      expect(editor.text).toBe(action === 'edit' ? 'HU!' : 'HU');
    },
  );
});
