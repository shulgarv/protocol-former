import { describe, expect, it } from 'vitest';
import type { ProtocolDocumentV1, ProtocolNodeRecord } from '../protocol/protocol-document';
import { projectBranches, visibleBranches } from '../views/protocol-editor/branch-projection';
import { applyInlineEdit, reserveCardSpace, scenarioGroups, scenarioOverview } from '../views/protocol-editor/scenario';

function graph(ids: string[], links: [string, string][]): ProtocolDocumentV1 {
  const nodes = ids.map((id): ProtocolNodeRecord => ({
    id, kind: id.startsWith('q') ? 'question' : 'answer', fields: {}, x: 0, y: 0, width: 200, height: 80,
  }));
  return {
    schema: 'radiprotocol.protocol', version: 1, id: 'test', title: 'Test', createdAt: '', updatedAt: '', nodes,
    edges: links.map(([fromNodeId, toNodeId], i) => ({ id: String(i), fromNodeId, toNodeId })),
  };
}

describe('scenario cards', () => {
  it('orders rows like the dialog and projects outgoing edges onto the owner only on the minimap', () => {
    const doc = graph(['q', 'a', 'b', 'q2'], [['q', 'a'], ['q', 'b'], ['a', 'q2']]);
    doc.nodes[0]!.fields = { optionOrder: ['stale', '1', '1'] };
    const original = structuredClone(doc);
    const { groups, owners } = scenarioGroups(doc);
    expect(groups.get('q')?.map(node => node.id)).toEqual(['b', 'a']);
    const overview = scenarioOverview(doc, owners, new Map());
    expect(overview.nodes.map(n => n.id)).toEqual(['q', 'q2']);
    expect(overview.edges).toEqual([{ id: '2', fromNodeId: 'q', toNodeId: 'q2' }]);
    expect(doc).toEqual(original);
  });

  it('never absorbs shared, flagged, branching, custom-labelled or loop answers', () => {
    const doc = graph(['q', 'shared', 'entry', 'warning', 'branch', 'custom', 'q2', 'body'], [
      ['q', 'shared'], ['q2', 'shared'], ['q', 'entry'], ['q', 'warning'], ['q', 'branch'], ['branch', 'q'],
      ['branch', 'q2'], ['q', 'custom'], ['q2', 'body'],
    ]);
    doc.nodes[2]!.fields = { startPointEnabled: true };
    doc.nodes[3]!.fields = { freeText: true };
    doc.nodes[6]!.fields = { loop: true };
    doc.edges[7]!.label = 'Transition';
    expect(scenarioGroups(doc).owners.size).toBe(0);
  });

  it('makes room under a growing card, cascading without touching adjacent columns or saved coordinates', () => {
    const doc = graph(['q', 'q2', 'q3', 'other'], []);
    doc.nodes[1]!.y = 120;
    doc.nodes[2]!.y = 230;
    doc.nodes[3]!.x = 250;
    const positions = reserveCardSpace(doc.nodes, new Map([['q', { x: 0, y: 0, width: 220, height: 190 }]]));
    expect(positions.get('q2')?.y).toBe(206);
    expect(positions.get('q3')?.y).toBe(302);
    expect(positions.get('other')?.y).toBe(0);
    expect(doc.nodes[1]!.y).toBe(120);
  });

  it('updates the default label without overwriting newer geometry or settings, and rejects stale or shared edits', () => {
    const doc = graph(['q', 'a', 'q2'], [['q', 'a']]);
    doc.nodes[1]!.fields = { displayLabel: 'A', answerText: 'Text' };
    doc.edges[0]!.label = 'A';
    const original = structuredClone(doc.nodes[1]!);
    doc.nodes[1]!.x = 777;
    doc.nodes[1]!.fields['separator'] = 'space';
    const values = { label: 'B', text: 'Line 1\nLine 2' };
    const changed = applyInlineEdit(doc, original, values, 'q')!;
    expect(changed.nodes[1]).toMatchObject({ x: 777, text: values.text, fields: { displayLabel: 'B', answerText: values.text, separator: 'space' } });
    expect(changed.edges[0]?.label).toBe('B');
    expect(applyInlineEdit(changed, original, values, 'q')).toBeNull();
    doc.edges.push({ id: 'other', fromNodeId: 'q2', toNodeId: 'a' });
    expect(applyInlineEdit(doc, original, values, 'q')).toBeNull();
  });
});

describe('answer branch projection', () => {
  it('folds nested continuations up to a merge without changing the graph or losing nested folds', () => {
    const doc = graph(['q', 'a', 'q2', 'b', 'q3', 'shared', 'end'], [
      ['q', 'a'], ['a', 'q2'], ['q2', 'b'], ['q', 'q3'], ['b', 'shared'], ['q3', 'shared'], ['shared', 'end'],
    ]);
    const before = structuredClone(doc);
    const { counts, hidden } = projectBranches(doc, new Set(['q', 'q2']));
    expect(counts).toEqual(new Map([['q', 1], ['q2', 1]]));
    const visible = visibleBranches(doc, hidden);
    expect(visible.nodes.map(n => n.id)).toEqual(['q', 'q3', 'shared', 'end']);
    expect(visible.edges.map(e => e.id)).toEqual(['3', '5', '6']);
    expect(projectBranches(doc, new Set(['q2'])).hidden).toEqual(new Set(['b']));
    expect(doc).toEqual(before);
  });

  it('leaves explicit entry points, legacy warnings and their continuations visible', () => {
    const doc = graph(['q', 'entry', 'warning', 'a', 'b'], [['q', 'entry'], ['q', 'warning'], ['entry', 'a'], ['warning', 'b']]);
    doc.nodes[1]!.fields = { startPointEnabled: true };
    doc.nodes[2]!.fields = { freeText: true };
    const { counts, hidden } = projectBranches(doc, new Set(['q']));
    expect(counts.size).toBe(0);
    expect(visibleBranches(doc, hidden)).toBe(doc);
  });

  it('keeps a loop header reachable and leaves disconnected rings alone', () => {
    const doc = graph(['q1', 'a', 'q2', 'b', 'start'], [['q1', 'a'], ['a', 'q1'], ['start', 'q2'], ['q2', 'b'], ['b', 'q2']]);
    doc.nodes[4]!.kind = 'start';
    const { counts, hidden } = projectBranches(doc, new Set(['q1', 'q2']));
    expect(hidden).toEqual(new Set(['b']));
    expect(counts).toEqual(new Map([['q2', 1]]));
  });
});
