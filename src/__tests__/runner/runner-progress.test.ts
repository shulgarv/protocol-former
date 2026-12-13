import { describe, expect, it, vi } from 'vitest';
import { RunnerProgress } from '../../runner/runner-progress';
import type { AtNodeState } from '../../runner/runner-state';

const common = { accumulatedText: '', canStepBack: false, canRedo: false, undoStackSize: 0 };
function at(currentNodeId: string): AtNodeState {
  return { ...common, status: 'at-node', currentNodeId };
}

describe('RunnerProgress', () => {
  it('uses the shortest route, holds progress across a loop and never retraverses on render or undo', () => {
    const adjacency = new Map([
      ['start', ['loop']], ['loop', ['body', 'exit']], ['body', ['tail']], ['tail', ['loop', 'exit']],
    ]);
    const get = vi.spyOn(adjacency, 'get');
    const progress = new RunnerProgress({ startNodeId: 'start', adjacency });
    expect(get).toHaveBeenCalledTimes(5);
    const loop = { ...common, status: 'awaiting-loop-pick' as const, nodeId: 'loop' };
    expect(progress.percent(loop)).toBe(33);
    expect(progress.percent(at('tail'))).toBe(99);
    expect(progress.percent(loop)).toBe(99);
    progress.resetWatermark();
    expect(progress.percent(at('exit'))).toBe(66);
    expect(get).toHaveBeenCalledTimes(5);
  });

  it('rounds the explicit start first, then scales snippet states over the remaining range', () => {
    const adjacency = new Map([
      ['s', ['before']], ['before', ['entry']], ['entry', ['snippet']], ['snippet', ['end']],
    ]);
    const progress = new RunnerProgress({ startNodeId: 's', adjacency }, 'entry');
    expect(progress.percent(at('entry'))).toBe(50);
    expect(progress.percent({ ...common, status: 'awaiting-snippet-pick', nodeId: 'snippet', subfolderPath: undefined })).toBe(75);
    expect(progress.percent({ ...common, status: 'awaiting-snippet-fill', nodeId: 'snippet', snippetId: 'id' })).toBe(75);
    expect(progress.percent(at('before'))).toBe(50); // Outside this session's reachable nodes.
    expect(progress.percent(at('entry'))).toBe(75);
  });

  it('handles a zero-length route and reserves 100% for completion', () => {
    const graph = { startNodeId: 'start', adjacency: new Map([['start', ['end']]]) };
    const progress = new RunnerProgress(graph, 'end');
    expect(progress.percent({ status: 'idle' })).toBe(0);
    expect(progress.percent(at('end'))).toBe(99);
    expect(progress.percent({ status: 'error', message: 'test' })).toBe(0);
    expect(progress.percent({ status: 'complete', finalText: '' })).toBe(100);
    expect(new RunnerProgress({ ...graph, adjacency: new Map() }).percent(at('start'))).toBe(0);
  });
});
