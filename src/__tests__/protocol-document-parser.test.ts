// src/__tests__/protocol-document-parser.test.ts
import { describe, it, expect } from 'vitest';
import { ProtocolDocumentParser } from '../protocol/protocol-document-parser';
import type { ProtocolDocumentV1 } from '../protocol/protocol-document';

const parser = new ProtocolDocumentParser();

function validDoc(overrides: Partial<ProtocolDocumentV1> = {}): ProtocolDocumentV1 {
  return {
    schema: 'radiprotocol.protocol',
    version: 1,
    id: 'test-1',
    title: 'Test Protocol',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    nodes: [],
    edges: [],
    ...overrides,
  };
}

describe('ProtocolDocumentParser — basic validation', () => {
  it('rejects invalid JSON', () => {
    const result = parser.parse('{ invalid json', 'test.rp.json');
    expect(result.success).toBe(false);
    expect((result as { error: string }).error).toContain('invalid JSON');
  });

  it('rejects missing schema field', () => {
    const doc = validDoc();
    (doc as unknown as Record<string, unknown>)['schema'] = undefined;
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(false);
    expect((result as { error: string }).error).toContain('schema');
  });

  it('rejects wrong schema name', () => {
    const doc = validDoc({ schema: 'wrong.schema' as never });
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(false);
  });

  it('rejects wrong version', () => {
    const doc = validDoc({ version: 99 as never });
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(false);
  });

  it('accepts valid minimal document', () => {
    const doc = validDoc();
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.graph.nodes.size).toBe(0);
      expect(result.graph.edges.length).toBe(0);
    }
  });
});

describe('ProtocolDocumentParser — node types', () => {
  function docWithNodes(
    nodes: Array<{ id: string; kind: string | null; fields?: Record<string, unknown> }>
  ): ProtocolDocumentV1 {
    return validDoc({
      nodes: nodes.map((n) => ({
        id: n.id,
        kind: n.kind as never,
        x: 0, y: 0, width: 250, height: 60,
        fields: n.fields ?? {},
      })),
    });
  }

  it('parses start node', () => {
    const doc = docWithNodes([{ id: 'n1', kind: 'start' }]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      const node = result.graph.nodes.get('n1');
      expect(node).toBeDefined();
      expect(node!.kind).toBe('start');
    }
  });

  it('parses question node with questionText in fields', () => {
    const doc = docWithNodes([{
      id: 'n1', kind: 'start',
    }, {
      id: 'n2', kind: 'question',
      fields: { questionText: 'What is the dose?' },
    }]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      const node = result.graph.nodes.get('n2');
      expect(node!.kind).toBe('question');
      expect((node as any).questionText).toBe('What is the dose?');
    }
  });

  it('parses answer node with displayLabel and separator', () => {
    const doc = docWithNodes([{
      id: 'n1', kind: 'start',
    }, {
      id: 'n2', kind: 'answer',
      fields: {
        answerText: '5 mL',
        displayLabel: 'Low',
        separator: 'newline',
      },
    }]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      const node = result.graph.nodes.get('n2');
      expect(node!.kind).toBe('answer');
      expect((node as any).answerText).toBe('5 mL');
      expect((node as any).displayLabel).toBe('Low');
      expect((node as any).radiprotocol_separator).toBe('newline');
    }
  });

  it('rejects all legacy answer prompts before constructing a runnable graph', () => {
    const doc = docWithNodes([
      { id: 'first', kind: 'answer', fields: { answerText: 'Prompt', freeText: true } },
      { id: 'second', kind: 'answer', fields: { radiprotocol_freeText: true } },
    ]);
    const result = parser.parseDocument(doc, 'test.rp.json');
    expect(result.success).toBe(false);
    if (result.success) return;
    expect(result.error).toContain('"first"');
    expect(result.error).toContain('"second"');
    expect(result.error).not.toContain('Prompt');
  });

  it('keeps ordinary answers and gives canonical false precedence over the old key', () => {
    const doc = docWithNodes([
      { id: 'false', kind: 'answer', fields: { answerText: 'Preset', freeText: false } },
      { id: 'absent', kind: 'answer', fields: { answerText: 'Preset' } },
      { id: 'malformed', kind: 'answer', fields: { answerText: 'Preset', freeText: 'true' } },
      {
        id: 'canonical-wins',
        kind: 'answer',
        fields: { answerText: 'Preset', freeText: false, radiprotocol_freeText: true },
      },
    ]);

    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');

    expect(result.success).toBe(true);
    if (!result.success) return;
    for (const id of ['false', 'absent', 'malformed', 'canonical-wins']) {
      expect(result.graph.nodes.get(id)).toMatchObject({ kind: 'answer', answerText: 'Preset' });
      expect(result.graph.nodes.get(id)).not.toHaveProperty('freeText');
    }
  });

  it('parses legacy radiprotocol_* field keys in .rp.json and prefers camelCase', () => {
    const doc = docWithNodes([{
      id: 'n1', kind: 'question',
      fields: { radiprotocol_questionText: 'Legacy question?' },
    }, {
      id: 'n2', kind: 'answer',
      fields: {
        radiprotocol_answerText: 'Legacy answer',
        radiprotocol_displayLabel: 'Legacy label',
        radiprotocol_separator: 'space',
        answerText: 'Modern answer',
      },
    }, {
      id: 'n3', kind: 'snippet',
      fields: {
        radiprotocol_subfolderPath: 'legacy/folder',
        radiprotocol_snippetPath: 'legacy/file.json',
        radiprotocol_snippetLabel: 'Legacy snippet',
        radiprotocol_snippetSeparator: 'newline',
      },
    }, {
      id: 'n4', kind: 'question',
      fields: { radiprotocol_questionText: 'Legacy question?', radiprotocol_loop: true },
    }]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect((result.graph.nodes.get('n1') as any).questionText).toBe('Legacy question?');
      expect((result.graph.nodes.get('n2') as any).answerText).toBe('Modern answer');
      expect((result.graph.nodes.get('n2') as any).displayLabel).toBe('Legacy label');
      expect((result.graph.nodes.get('n2') as any).radiprotocol_separator).toBe('space');
      expect((result.graph.nodes.get('n3') as any).subfolderPath).toBe('legacy/folder');
      expect((result.graph.nodes.get('n3') as any).radiprotocol_snippetPath).toBe('legacy/file.json');
      expect((result.graph.nodes.get('n3') as any).snippetLabel).toBe('Legacy snippet');
      expect((result.graph.nodes.get('n3') as any).radiprotocol_snippetSeparator).toBe('newline');
      expect((result.graph.nodes.get('n4') as any).questionText).toBe('Legacy question?');
      expect((result.graph.nodes.get('n4') as any).loop).toBe(true);
    }
  });

  it('parses text-block node with content', () => {
    const doc = docWithNodes([{
      id: 'n1', kind: 'text-block',
      fields: { content: 'Summary text' },
    }]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      const node = result.graph.nodes.get('n1');
      expect((node as any).content).toBe('Summary text');
    }
  });

  it('parses a looped question with loop: true', () => {
    const doc = docWithNodes([{
      id: 'n1', kind: 'question',
      fields: { questionText: 'Repeat for each slice?', loop: true },
    }]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      const node = result.graph.nodes.get('n1');
      expect(node!.kind).toBe('question');
      expect((node as any).questionText).toBe('Repeat for each slice?');
      expect((node as any).loop).toBe(true);
    }
  });

  it('preserves loop flag three states: true, false, absent (non-boolean → undefined)', () => {
    const doc = docWithNodes([
      { id: 'n1', kind: 'question', fields: { questionText: 'Q1', loop: true } },
      { id: 'n2', kind: 'question', fields: { questionText: 'Q2', loop: false } },
      { id: 'n3', kind: 'question', fields: { questionText: 'Q3' } },
      { id: 'n4', kind: 'question', fields: { questionText: 'Q4', loop: 'true' } },
    ]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect((result.graph.nodes.get('n1') as any).loop).toBe(true);
      expect((result.graph.nodes.get('n2') as any).loop).toBe(false);
      expect((result.graph.nodes.get('n3') as any).loop).toBeUndefined();
      expect((result.graph.nodes.get('n4') as any).loop).toBeUndefined();
    }
  });

  it('rejects legacy "loop" kind (migration is the sole bridge)', () => {
    const doc = docWithNodes([{ id: 'n1', kind: 'loop' as never, fields: { headerText: 'Legacy loop' } }]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(false);
    expect((result as { error: string }).error).toContain('loop');
  });

  it('parses snippet node with subfolderPath', () => {
    const doc = docWithNodes([{
      id: 'n1', kind: 'snippet',
      fields: { subfolderPath: 'protocols/dose', snippetLabel: 'Dose Snippet' },
    }]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      const node = result.graph.nodes.get('n1');
      expect(node!.kind).toBe('snippet');
      expect((node as any).subfolderPath).toBe('protocols/dose');
    }
  });

  it('skips null-kind nodes silently', () => {
    const doc = docWithNodes([
      { id: 'n1', kind: 'start' },
      { id: 'n2', kind: null },
    ]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.graph.nodes.size).toBe(1);
    }
  });

  it('rejects unknown kind', () => {
    const doc = docWithNodes([{ id: 'n1', kind: 'unknown-kind' }]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(false);
    expect((result as { error: string }).error).toContain('unknown-kind');
  });

  it('rejects free-text-input kind', () => {
    const doc = docWithNodes([{ id: 'n1', kind: 'free-text-input' as never }]);
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(false);
    expect((result as { error: string }).error).toContain('free-text-input');
  });
});

describe('ProtocolDocumentParser — optionOrder', () => {
  function docWithQuestion(fields: Record<string, unknown>): ProtocolDocumentV1 {
    return validDoc({
      nodes: [
        { id: 'n-start', kind: 'start', x: 0, y: 0, width: 250, height: 60, fields: {} },
        { id: 'n-q', kind: 'question', x: 0, y: 0, width: 250, height: 60, fields },
      ],
    });
  }

  it('absent optionOrder → undefined', () => {
    const result = parser.parse(JSON.stringify(docWithQuestion({ questionText: 'Q?' })), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect((result.graph.nodes.get('n-q') as any).optionOrder).toBeUndefined();
    }
  });

  it('valid string[] → verbatim (unknown ids preserved for round-trip)', () => {
    const result = parser.parse(JSON.stringify(docWithQuestion({
      questionText: 'Q?', optionOrder: ['e1', 'e2', 'e-stale'],
    })), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect((result.graph.nodes.get('n-q') as any).optionOrder).toEqual(['e1', 'e2', 'e-stale']);
    }
  });

  it('empty array [] → [] (distinct from undefined)', () => {
    const result = parser.parse(JSON.stringify(docWithQuestion({
      questionText: 'Q?', optionOrder: [],
    })), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect((result.graph.nodes.get('n-q') as any).optionOrder).toEqual([]);
    }
  });

  it('non-array values → undefined (42, "e1,e2", null, object)', () => {
    const cases: Array<Record<string, unknown>> = [
      { questionText: 'Q?', optionOrder: 42 },
      { questionText: 'Q?', optionOrder: 'e1,e2' },
      { questionText: 'Q?', optionOrder: null },
      { questionText: 'Q?', optionOrder: { e1: true } },
    ];
    for (const fields of cases) {
      const result = parser.parse(JSON.stringify(docWithQuestion(fields)), 'test.rp.json');
      expect(result.success).toBe(true);
      if (result.success) {
        expect((result.graph.nodes.get('n-q') as any).optionOrder).toBeUndefined();
      }
    }
  });

  it('array with a non-string element → undefined (whole-field type violation)', () => {
    const result = parser.parse(JSON.stringify(docWithQuestion({
      questionText: 'Q?', optionOrder: ['e1', 42, 'e3'],
    })), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect((result.graph.nodes.get('n-q') as any).optionOrder).toBeUndefined();
    }
  });

  it('coexists with loop toggle', () => {
    const result = parser.parse(JSON.stringify(docWithQuestion({
      questionText: 'Q?', loop: true, optionOrder: ['e1', 'e2'],
    })), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      const node = result.graph.nodes.get('n-q') as any;
      expect(node.loop).toBe(true);
      expect(node.optionOrder).toEqual(['e1', 'e2']);
    }
  });
});

describe('ProtocolDocumentParser — edges and adjacency', () => {
  function docWithEdge(
    from: string,
    to: string,
    label?: string
  ): ProtocolDocumentV1 {
    return validDoc({
      nodes: [
        { id: 'n-start', kind: 'start', x: 0, y: 0, width: 250, height: 60, fields: {} },
        { id: 'n-q', kind: 'question', x: 0, y: 100, width: 250, height: 60, fields: { questionText: 'Q?' } },
      ],
      edges: [
        { id: 'e1', fromNodeId: from, toNodeId: to, ...(label && { label }) },
      ],
    });
  }

  it('builds adjacency from edges', () => {
    const doc = docWithEdge('n-start', 'n-q');
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.graph.adjacency.get('n-start')).toEqual(['n-q']);
      expect(result.graph.reverseAdjacency.get('n-q')).toEqual(['n-start']);
    }
  });

  it('skips edges referencing missing nodes', () => {
    const doc = docWithEdge('n-nonexistent', 'n-q');
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.graph.edges.length).toBe(0);
    }
  });

  it('preserves edge labels', () => {
    const doc = docWithEdge('n-start', 'n-q', 'Yes');
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.graph.edges[0]!.label).toBe('Yes');
    }
  });

  it('preserves edge isLoopExit flag', () => {
    const doc = validDoc({
      nodes: [
        { id: 'n-start', kind: 'start', x: 0, y: 0, width: 250, height: 60, fields: {} },
        { id: 'n-q', kind: 'question', x: 0, y: 100, width: 250, height: 60, fields: { questionText: 'Q?', loop: true } },
      ],
      edges: [
        { id: 'e1', fromNodeId: 'n-q', toNodeId: 'n-start', label: 'Done', isLoopExit: true },
        { id: 'e2', fromNodeId: 'n-q', toNodeId: 'n-start', label: 'Body' },
      ],
    });
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.graph.edges[0]!.isLoopExit).toBe(true);
      expect(result.graph.edges[1]!.isLoopExit).toBeUndefined();
    }
  });

  it('finds startNodeId from graph', () => {
    const doc = docWithEdge('n-start', 'n-q');
    const result = parser.parse(JSON.stringify(doc), 'test.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.graph.startNodeId).toBe('n-start');
    }
  });
});

describe('ProtocolDocumentParser — canvasFilePath mapping', () => {
  it('uses protocolFilePath as canvasFilePath in graph', () => {
    const doc = validDoc({
      nodes: [{ id: 'n1', kind: 'start', x: 0, y: 0, width: 250, height: 60, fields: {} }],
    });
    const result = parser.parse(JSON.stringify(doc), 'protocols/my-protocol.rp.json');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.graph.canvasFilePath).toBe('protocols/my-protocol.rp.json');
    }
  });
});
