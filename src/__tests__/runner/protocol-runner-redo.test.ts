import { describe, expect, it } from 'vitest';
import { ProtocolRunner } from '../../runner/protocol-runner';
import { branchingGraph, linearGraph, snippetNodeWithExitGraph } from '../fixtures/protocol-document-fixtures';

describe('ProtocolRunner — redo', () => {
  it('starts without redo history and ignores redo on an empty stack', () => {
    const runner = new ProtocolRunner();
    runner.start(linearGraph());
    const initial = runner.getState();
    expect(initial).toMatchObject({ status: 'at-node', canRedo: false });
    runner.redo();
    expect(runner.getState()).toEqual(initial);
  });

  it('restores the picker, accumulated text and undo entry across repeated undo/redo cycles', async () => {
    const runner = new ProtocolRunner();
    runner.start(snippetNodeWithExitGraph());
    expect(runner.chooseAnswer('n-a1')).toBe(true);
    const picker = runner.getState();
    expect(picker).toMatchObject({
      status: 'awaiting-snippet-pick', nodeId: 'n-snippet1', accumulatedText: 'A1', canStepBack: true, canRedo: false,
    });

    for (let cycle = 0; cycle < 2; cycle++) {
      runner.stepBack();
      expect(runner.getState()).toMatchObject({
        status: 'at-node', currentNodeId: 'n-q1', accumulatedText: '', canStepBack: false, canRedo: true,
      });
      runner.redo();
      expect(runner.getState()).toEqual(picker);
      await Promise.resolve(); // Release the same-tick stepBack guard before the next action.
    }
  });

  it('discards the previous terminal answer when a different branch is chosen after undo', () => {
    const runner = new ProtocolRunner();
    runner.start(branchingGraph());
    expect(runner.chooseAnswer('n-a1')).toBe(true);
    expect(runner.getState()).toEqual({ status: 'complete', finalText: 'A1' });
    runner.stepBack();
    expect(runner.getState()).toMatchObject({ status: 'at-node', currentNodeId: 'n-q1', canRedo: true });

    expect(runner.chooseAnswer('n-a2')).toBe(true);
    expect(runner.getState()).toEqual({ status: 'complete', finalText: 'A2' });
    runner.redo();
    expect(runner.getState()).toEqual({ status: 'complete', finalText: 'A2' });
  });

  it('clears redo history when restarting a session', () => {
    const runner = new ProtocolRunner();
    const graph = branchingGraph();
    runner.start(graph);
    expect(runner.chooseAnswer('n-a1')).toBe(true);
    runner.stepBack();
    expect(runner.getState()).toMatchObject({ status: 'at-node', canRedo: true });

    runner.start(graph);
    expect(runner.getState()).toMatchObject({ status: 'at-node', currentNodeId: 'n-q1', canRedo: false });
  });
});
