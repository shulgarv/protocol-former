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

  it('deletes only the node and its incoming and outgoing edges', () => {
    const { doc } = fixture();
    const result = applyNodeEdit(doc, { type: 'delete', id: 'a' });
    expect(result.nodes.map(node => node.id)).toEqual(['start', 'q']);
    expect(result.edges.map(edge => edge.id)).toEqual(['other']);
    expect(doc.edges).toHaveLength(4);
  });
});
