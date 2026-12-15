import { describe, expect, it } from 'vitest';
import { EditorState, type Transaction, type TransactionSpec } from '@codemirror/state';
import { redo, undo } from '@codemirror/commands';
import { authoringHistory, choiceLines, fieldCaption, fieldSelection, fieldTransaction, readTemplate } from '../../views/snippet-authoring';
import { parseMarkdownTemplate, serializeMarkdownTemplate } from '../../snippets/md-template';
import type { SnippetPlaceholder } from '../../snippets/snippet-model';

const side: SnippetPlaceholder = { id: 'сторона', label: 'Сторона', type: 'choice', options: ['правой', 'левой'], separator: ' и ' };
const size: SnippetPlaceholder = { id: 'размер', label: 'Размер', type: 'free-text' };

function editor(doc: string, fields: SnippetPlaceholder[] = []) {
  const target = {
    state: EditorState.create({ doc, extensions: authoringHistory(fields) }),
    dispatch(tr: Transaction) { target.state = tr.state; },
    change(spec: TransactionSpec) { target.dispatch(target.state.update(spec)); },
    read() { return readTemplate(target.state); },
  };
  return target;
}

describe('visual template authoring', () => {
  it('keeps selection boundary spaces and shows the first option or free text label', () => {
    const e = editor('В правой почке 12 мм.');
    e.change({ selection: { anchor: 9, head: 1 } });
    const range = fieldSelection(e.state)!;
    expect(e.state.sliceDoc(range.from, range.to)).toBe('правой');
    e.change(fieldTransaction(e.state, range, side));
    const start = e.read().template.indexOf('12');
    e.change(fieldTransaction(e.state, { from: start, to: start + 2 }, size));
    expect(e.read().template).toBe('В {{сторона}} почке {{размер}} мм.');
    expect(e.read().placeholders.map(fieldCaption)).toEqual(['правой', 'Размер']);
    const markdown = serializeMarkdownTemplate({ ...e.read(), kind: 'md-template', name: 'Test', path: 'test.md', validationError: null });
    expect(markdown).not.toContain('12');
    expect(parseMarkdownTemplate('test.md', markdown, '')).toMatchObject({ placeholders: [side, size], validationError: null });
  });

  it('undoes and redoes both conversion and settings-only changes', () => {
    const e = editor('12');
    e.change(fieldTransaction(e.state, { from: 0, to: 2 }, size));
    e.change(fieldTransaction(e.state, e.read().ranges[0]!, side));
    expect(e.read().placeholders).toEqual([{ ...side, id: size.id }]);
    undo(e);
    expect(e.read().placeholders).toEqual([size]);
    undo(e);
    expect(e.read()).toMatchObject({ template: '12', placeholders: [] });
    redo(e);
    redo(e);
    expect(e.read().placeholders).toEqual([{ ...side, id: size.id }]);
  });

  it('orders new questions by location, permits manual reorder, and avoids duplicate identifiers', () => {
    const e = editor('A {{размер}}', [size]);
    e.change(fieldTransaction(e.state, { from: 0, to: 1 }, size));
    expect(e.read().placeholders.map(f => f.id)).toEqual(['размер-2', 'размер']);
    e.change(fieldTransaction(e.state, e.read().ranges[0]!, size, 1));
    expect(e.read().placeholders.map(f => f.id)).toEqual(['размер', 'размер-2']);
    expect(e.read().template).toBe('{{размер-2}} {{размер}}');
  });

  it('keeps repeated padded references until the last removal, and restores them on paste', () => {
    const e = editor('{{ сторона }}: {{сторона}}', [side]);
    e.change({ changes: { from: 0, to: e.read().ranges[0]!.to } });
    expect(e.read().placeholders).toEqual([side]);
    e.change({ changes: { from: 0, to: e.state.doc.length } });
    expect(e.read().placeholders).toEqual([]);
    e.change({ changes: { from: 0, insert: '{{сторона}}' } });
    expect(e.read().placeholders).toEqual([side]);
  });

  it('preserves pre-existing detached definitions when editing an old file', () => {
    const e = editor('A {{сторона}}', [size, side]);
    e.change({ changes: { from: 0, to: 1, insert: 'B' } });
    expect(e.read().placeholders).toEqual([size, side]);
  });

  it('does not nest fields and detects undeclared tokens', () => {
    const e = editor('A {{размер}} {{unknown}}', [size]);
    e.change({ selection: { anchor: 0, head: e.state.doc.length } });
    expect(fieldSelection(e.state)).toBeNull();
    expect(e.read().ranges.map(r => r.field)).toEqual([size, undefined]);
  });

  it('supports empty selections, punctuation-only labels, and pasting one option per line', () => {
    const e = editor('');
    e.change(fieldTransaction(e.state, fieldSelection(e.state)!, { label: '№', type: 'free-text' }));
    expect(e.read().template).toBe('{{field}}');
    expect(choiceLines(' правой\r\n\nлевой \n')).toEqual(side.options);
    expect(choiceLines(' \n')).toEqual([]);
  });
});
