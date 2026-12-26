import { describe, expect, it } from 'vitest';
import { filterOverviewItems, overviewItems, overviewKindLabel } from '../views/protocol-editor/overview';
import type { ProtocolNodeRecord } from '../protocol/protocol-document';

const t = (key: string): string => ({
  'protocolEditor.untyped': 'untyped',
  'protocolEditor.nodeKind.start': 'Start',
  'protocolEditor.nodeKind.question': 'Question',
  'protocolEditor.nodeKind.answer': 'Answer',
  'protocolEditor.nodeKind.snippet': 'Snippet',
}[key] ?? key);

function node(overrides: Partial<ProtocolNodeRecord>): ProtocolNodeRecord {
  return { id: 'n', kind: 'question', x: 0, y: 0, width: 200, height: 80, fields: {}, ...overrides };
}

describe('protocol editor overview items', () => {
  it('maps rendered nodes to navigable titles and kind tokens', () => {
    const items = overviewItems([
      node({ id: 'q', kind: 'question', text: 'Where is the pain?', fields: { questionText: 'Where is the pain?' } }),
      node({ id: 'a', kind: 'answer', fields: { displayLabel: 'Left', answerText: 'Left side' } }),
      node({ id: 'u', kind: null, text: '' }),
    ], t);
    expect(items).toEqual([
      { id: 'q', kind: 'question', title: 'Where is the pain?' },
      { id: 'a', kind: 'answer', title: 'Left' },
      { id: 'u', kind: 'untyped', title: 'untyped' },
    ]);
  });

  it('filters by title or localized kind, case-insensitively, and returns all items for a blank query', () => {
    const items = overviewItems([
      node({ id: 'q', kind: 'question', text: 'Where is the pain?' }),
      node({ id: 'a', kind: 'answer', text: 'Left side' }),
    ], t);
    expect(filterOverviewItems(items, '  ', t).map(item => item.id)).toEqual(['q', 'a']);
    expect(filterOverviewItems(items, 'LEFT', t).map(item => item.id)).toEqual(['a']);
    expect(filterOverviewItems(items, 'question', t).map(item => item.id)).toEqual(['q']);
    expect(filterOverviewItems(items, 'zzz', t)).toEqual([]);
  });

  it('labels loop node kinds verbatim and untyped nodes via the locale', () => {
    expect(overviewKindLabel('loop-start', t)).toBe('loop-start');
    expect(overviewKindLabel('loop-end', t)).toBe('loop-end');
    expect(overviewKindLabel('untyped', t)).toBe('untyped');
    expect(overviewKindLabel('snippet', t)).toBe('Snippet');
  });
});
