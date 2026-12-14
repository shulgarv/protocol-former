// protocol-runner-start-from-answer.test.ts
import { describe, it, expect } from 'vitest';
import { ProtocolRunner } from '../../runner/protocol-runner';
import type { ProtocolGraph, RPNode, RPEdge } from '../../graph/graph-model';

const base = { x: 0, y: 0, width: 10, height: 10 };

function graph(nodes: RPNode[], edges: RPEdge[], startNodeId = 'start'): ProtocolGraph {
  const map = new Map<string, RPNode>();
  for (const n of nodes) map.set(n.id, n);
  const adjacency = new Map<string, string[]>();
  for (const e of edges) {
    const list = adjacency.get(e.fromNodeId);
    if (list === undefined) adjacency.set(e.fromNodeId, [e.toNodeId]);
    else list.push(e.toNodeId);
  }
  return {
    canvasFilePath: 'test.rp.json',
    nodes: map,
    edges,
    adjacency,
    reverseAdjacency: new Map(),
    startNodeId,
  };
}

describe('ProtocolRunner.start with an explicit Answer start node', () => {
  it('preset Answer: appends answerText and halts at the next node', () => {
    const g = graph(
      [
        { ...base, id: 'start', kind: 'start' },
        { ...base, id: 'a1', kind: 'answer', answerText: 'ANSWER_VALUE', displayLabel: 'A1' },
        { ...base, id: 'q1', kind: 'question', questionText: 'Q1' },
      ],
      [
        { id: 'e1', fromNodeId: 'start', toNodeId: 'a1' },
        { id: 'e2', fromNodeId: 'a1', toNodeId: 'q1' },
      ],
    );
    const runner = new ProtocolRunner();
    runner.start(g, 'a1');
    const state = runner.getState();
    expect(state.status).toBe('at-node');
    if (state.status !== 'at-node') return;
    expect(state.currentNodeId).toBe('q1');
    expect(state.accumulatedText).toBe('ANSWER_VALUE');
  });
});
