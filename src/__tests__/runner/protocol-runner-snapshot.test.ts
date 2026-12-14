import { describe, expect, it } from 'vitest';
import type { ProtocolGraph, RPNode } from '../../graph/graph-model';
import { ProtocolRunner } from '../../runner/protocol-runner';
import { linearGraph, snippetNodeWithExitGraph, unifiedLoopValidGraph } from '../fixtures/protocol-document-fixtures';

function roundTrip(runner: ProtocolRunner, graph: ProtocolGraph): ProtocolRunner {
  const saved = runner.getSerializableState();
  if (!saved) throw new Error(`Missing snapshot for ${runner.getState().status}`);
  const restored = new ProtocolRunner();
  restored.setGraph(graph);
  restored.restoreFrom(JSON.parse(JSON.stringify(saved)) as typeof saved);
  expect(restored.getSerializableState()).toEqual(saved);
  expect(restored.getState()).toEqual(runner.getState());
  return restored;
}

describe('ProtocolRunner snapshots outside an active session', () => {
  it('returns null before start', () => {
    expect(new ProtocolRunner().getSerializableState()).toBeNull();
  });

  it('returns null after the final answer', () => {
    const runner = new ProtocolRunner();
    runner.start(linearGraph());
    expect(runner.chooseAnswer('n-a1')).toBe(true);
    expect(runner.getState().status).toBe('complete');
    expect(runner.getSerializableState()).toBeNull();
  });

  it('returns null after a traversal error', () => {
    const runner = new ProtocolRunner();
    runner.start(linearGraph(), 'missing');
    expect(runner.getState().status).toBe('error');
    expect(runner.getSerializableState()).toBeNull();
  });
});

describe('snippet snapshots', () => {
  it('restores the picker with the snippet node, folder and accumulated text', () => {
    const graph = snippetNodeWithExitGraph();
    const runner = new ProtocolRunner();
    runner.start(graph);
    expect(runner.chooseAnswer('n-a1')).toBe(true);
    expect(runner.getSerializableState()).toMatchObject({
      runnerStatus: 'awaiting-snippet-pick', currentNodeId: 'n-snippet1',
    });
    expect(roundTrip(runner, graph).getState()).toMatchObject({
      status: 'awaiting-snippet-pick', nodeId: 'n-snippet1', subfolderPath: 'CT',
    });
  });

  it('restores a selected snippet and can step back to its picker', () => {
    const graph = snippetNodeWithExitGraph();
    const runner = new ProtocolRunner();
    runner.start(graph);
    runner.chooseAnswer('n-a1');
    runner.pickSnippet('example.md');
    const restored = roundTrip(runner, graph);
    expect(restored.getState()).toMatchObject({
      status: 'awaiting-snippet-fill', nodeId: 'n-snippet1', snippetId: 'example.md',
    });
    restored.stepBack();
    expect(restored.getState()).toMatchObject({ status: 'awaiting-snippet-pick', nodeId: 'n-snippet1' });
  });
});

function branchGraph(): ProtocolGraph {
  const box = { x: 0, y: 0, width: 100, height: 60 };
  return {
    canvasFilePath: 'branch.rp.json',
    nodes: new Map<string, RPNode>([
      ['start', { ...box, id: 'start', kind: 'start' }],
      ['question', { ...box, id: 'question', kind: 'question', questionText: 'Q?' }],
      ['answer', { ...box, id: 'answer', kind: 'answer', answerText: 'A' }],
      ['snippet', { ...box, id: 'snippet', kind: 'snippet', subfolderPath: 'foo' }],
    ]),
    edges: [
      { id: 'e0', fromNodeId: 'start', toNodeId: 'question' },
      { id: 'e1', fromNodeId: 'question', toNodeId: 'answer' },
      { id: 'e2', fromNodeId: 'question', toNodeId: 'snippet' },
    ],
    adjacency: new Map([['start', ['question']], ['question', ['answer', 'snippet']]]),
    reverseAdjacency: new Map([['question', ['start']], ['answer', ['question']], ['snippet', ['question']]]),
    startNodeId: 'start',
  };
}

describe('snippet branch snapshots', () => {
  it('restores an unselected branch list without adding an undo entry', () => {
    const graph = branchGraph();
    const runner = new ProtocolRunner();
    runner.start(graph);
    expect(runner.getSerializableState()).toMatchObject({
      runnerStatus: 'at-node', currentNodeId: 'question', undoStack: [],
    });
    expect(roundTrip(runner, graph).getState()).toMatchObject({ status: 'at-node', currentNodeId: 'question' });
  });

  it('preserves returnToBranchList so back from the picker restores the question', () => {
    const graph = branchGraph();
    const runner = new ProtocolRunner();
    runner.start(graph);
    runner.chooseSnippetBranch('snippet');
    const restored = roundTrip(runner, graph);
    expect(restored.getState()).toMatchObject({ status: 'awaiting-snippet-pick', nodeId: 'snippet' });
    expect(restored.getSerializableState()?.undoStack).toMatchObject([
      { returnToBranchList: true, nodeId: 'question' },
    ]);
    restored.stepBack();
    expect(restored.getState()).toMatchObject({ status: 'at-node', currentNodeId: 'question' });
  });
});

describe('loop snapshots', () => {
  it('preserves the first frame and its undo entry even when the picker is the first halt', () => {
    const graph = unifiedLoopValidGraph();
    const runner = new ProtocolRunner();
    runner.start(graph);
    expect(runner.getSerializableState()).toMatchObject({
      runnerStatus: 'awaiting-loop-pick', currentNodeId: 'n-loop', accumulatedText: '',
      loopContextStack: [{ loopNodeId: 'n-loop', iteration: 1 }],
      undoStack: [expect.objectContaining({ restoreStatus: 'awaiting-loop-pick' })],
      snippetId: null, snippetNodeId: null,
    });
    expect(roundTrip(runner, graph).getState()).toMatchObject({
      status: 'awaiting-loop-pick', nodeId: 'n-loop', canStepBack: true,
    });
  });

  it('preserves the iteration and accumulated answer when the body returns to the picker', () => {
    const graph = unifiedLoopValidGraph();
    const runner = new ProtocolRunner();
    runner.start(graph);
    expect(runner.chooseLoopBranch('e2')).toBe(true);
    expect(runner.chooseAnswer('n-a1')).toBe(true);
    const restored = roundTrip(runner, graph);
    expect(restored.getState()).toMatchObject({
      status: 'awaiting-loop-pick', nodeId: 'n-loop', accumulatedText: '1 cm',
    });
    expect(restored.getSerializableState()?.loopContextStack).toMatchObject([
      { loopNodeId: 'n-loop', iteration: 2 },
    ]);
  });

  it('preserves restoreStatus so back from a body question re-enters the picker', () => {
    const graph = unifiedLoopValidGraph();
    const runner = new ProtocolRunner();
    runner.start(graph);
    expect(runner.chooseLoopBranch('e2')).toBe(true);
    const restored = roundTrip(runner, graph);
    expect(restored.getState()).toMatchObject({ status: 'at-node', currentNodeId: 'n-q1', canStepBack: true });
    expect(restored.getSerializableState()?.undoStack.at(-1)?.restoreStatus).toBe('awaiting-loop-pick');
    restored.stepBack();
    expect(restored.getState()).toMatchObject({ status: 'awaiting-loop-pick', nodeId: 'n-loop' });
  });
});
