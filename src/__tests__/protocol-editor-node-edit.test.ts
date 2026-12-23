import { describe, expect, it } from 'vitest';
import { createEmptyProtocolDocument, type ProtocolNodeRecord } from '../protocol/protocol-document';
import { applyNodeEdit, withNodeFields } from '../views/protocol-editor/node-edit';

function fixture() {
  const doc = createEmptyProtocolDocument('test', 'Test', new Date(0), 'start');
  const answer: ProtocolNodeRecord = {
    id: 'a', kind: 'answer', text: 'Old', fields: { answerText: 'Old' },
    x: 0, y: 0, width: 200, height: 80,
  };
  doc.nodes.push(answer, { ...answer, kind: 'question', id: 'q' });
  doc.edges.push(
    { id: 'auto', fromNodeId: 'start', toNodeId: 'a', label: 'Old' },
    { id: 'custom', fromNodeId: 'q', toNodeId: 'a', label: 'Custom' },
    { id: 'out', fromNodeId: 'a', toNodeId: 'q' },
    { id: 'other', fromNodeId: 'start', toNodeId: 'q' },
  );
  return { doc, answer };
}

describe('protocol editor node edits', () => {
  it('updates automatic captions without changing authored captions or the original document', () => {
    const { doc, answer } = fixture();
    const node = withNodeFields(answer, { answerText: 'New', displayLabel: 'Button' });
    const result = applyNodeEdit(doc, { type: 'save', node });
    expect(result.nodes[1]?.text).toBe('New');
    expect(result.edges.map(edge => edge.label)).toEqual(['Button', 'Custom', undefined, undefined]);
    expect(doc.edges[0]?.label).toBe('Old');
    expect(answer.text).toBe('Old');
  });

  it('clears stale text and automatic captions for an explicitly empty answer', () => {
    const { doc, answer } = fixture();
    const node = withNodeFields(answer, { answerText: '' });
    const result = applyNodeEdit(doc, { type: 'save', node });
    expect(result.nodes[1]?.text).toBe('');
    expect(result.edges[0]?.label).toBeUndefined();
    expect(result.edges[1]?.label).toBe('Custom');
  });

  it.each(['TB', 'LR'] as const)('places new answers in free slots (%s) without moving existing nodes or opting into ordering', direction => {
    const { doc } = fixture();
    doc.layoutDirection = direction;
    const question = doc.nodes[2]!;
    const vertical = direction === 'TB';
    const first = { x: vertical ? 0 : 280, y: vertical ? 160 : 0 };
    Object.assign(doc.nodes[1]!, first);
    const original = structuredClone(doc);
    const result = applyNodeEdit(doc, {
      type: 'save', node: withNodeFields(question, { questionText: 'Choose' }),
      answers: [{ label: 'One', answerText: '' }, { label: '', answerText: 'Two' }],
    });
    expect(doc).toEqual(original);
    expect(result.nodes[1]).toEqual(doc.nodes[1]);
    expect(result.nodes[2]?.fields).toEqual({ questionText: 'Choose' });
    expect(result.nodes.slice(3).map(({ x, y }) => ({ x, y }))).toEqual(vertical
      ? [{ x: 224, y: 160 }, { x: 448, y: 160 }]
      : [{ x: 280, y: 104 }, { x: 280, y: 208 }]);
    expect(result.edges.slice(4).map(edge => edge.label)).toEqual(['One', 'Two']);
    expect(result.edges.slice(4).map(edge => edge.toNodeId)).toEqual(result.nodes.slice(3).map(n => n.id));
  });

  it('does not append dangling answers if the question disappeared before save', () => {
    const { doc } = fixture();
    const node = doc.nodes.pop()!;
    expect(() => applyNodeEdit(doc, { type: 'save', node, answers: [{ label: 'Yes', answerText: '' }] })).toThrow();
    expect(doc.nodes).toHaveLength(2);
    expect(doc.edges).toHaveLength(4);
  });

  it('deletes only the node and its incoming and outgoing edges', () => {
    const { doc } = fixture();
    const result = applyNodeEdit(doc, { type: 'delete', id: 'a' });
    expect(result.nodes.map(node => node.id)).toEqual(['start', 'q']);
    expect(result.edges.map(edge => edge.id)).toEqual(['other']);
    expect(doc.edges).toHaveLength(4);
  });
});
