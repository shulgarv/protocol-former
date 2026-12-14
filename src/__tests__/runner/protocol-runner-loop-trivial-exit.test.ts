import { describe, expect, it } from 'vitest';
import { GraphValidator } from '../../graph/graph-validator';
import { createEmptyProtocolDocument, type ProtocolEdgeRecord, type ProtocolNodeRecord } from '../../protocol/protocol-document';
import { ProtocolDocumentParser } from '../../protocol/protocol-document-parser';
import { ProtocolRunner } from '../../runner/protocol-runner';

const box = { x: 0, y: 0, width: 100, height: 40 };

function loop(id: string): ProtocolNodeRecord {
  return { ...box, id, kind: 'question', fields: { questionText: id, loop: true } };
}

function snippet(id: string): ProtocolNodeRecord {
  return { ...box, id, kind: 'snippet', fields: { snippetPath: `${id}.md` } };
}

function answer(id: string): ProtocolNodeRecord {
  return { ...box, id, kind: 'answer', fields: { answerText: id } };
}

function start(nodes: ProtocolNodeRecord[], edges: ProtocolEdgeRecord[]): ProtocolRunner {
  const doc = createEmptyProtocolDocument('loops', 'Loop exits', new Date(0), 'start');
  doc.nodes.push(...nodes);
  doc.edges = edges;
  const parsed = new ProtocolDocumentParser().parse(JSON.stringify(doc), 'loops.rp.json');
  if (!parsed.success) throw new Error(parsed.error);
  expect(new GraphValidator().validate(parsed.graph)).toEqual([]);
  const runner = new ProtocolRunner();
  runner.start(parsed.graph);
  return runner;
}

function loopFrameIds(runner: ProtocolRunner): string[] {
  const snapshot = runner.getSerializableState();
  if (!snapshot) throw new Error(`Expected an active session, got ${runner.getState().status}`);
  return snapshot.loopContextStack.map(frame => frame.loopNodeId);
}

// A body branch that reaches the exit's destination closes the loop even if
// the user never selected the exit edge. A terminal branch instead repeats it.
describe('loop bodies with a shared exit destination', () => {
  it('returns from a terminal snippet to the same picker, then closes it via a preset answer', () => {
    const runner = start([
      loop('repeat'), snippet('detail'), answer('preset'),
      { ...box, id: 'next', kind: 'question', fields: { questionText: 'Next?' } }, answer('done'),
    ], [
      { id: 'begin', fromNodeId: 'start', toNodeId: 'repeat' },
      { id: 'add', fromNodeId: 'repeat', toNodeId: 'detail' },
      { id: 'accept', fromNodeId: 'repeat', toNodeId: 'preset' },
      { id: 'continue', fromNodeId: 'preset', toNodeId: 'next' },
      { id: 'exit', fromNodeId: 'repeat', toNodeId: 'next', isLoopExit: true },
      { id: 'finish', fromNodeId: 'next', toNodeId: 'done' },
    ]);

    expect(runner.chooseLoopBranch('add')).toBe(true);
    expect(runner.getState().status).toBe('awaiting-snippet-fill');
    runner.completeSnippet('Detail');
    expect(runner.getState()).toMatchObject({ status: 'awaiting-loop-pick', nodeId: 'repeat' });
    expect(loopFrameIds(runner)).toEqual(['repeat']);

    expect(runner.chooseLoopBranch('accept')).toBe(true);
    expect(runner.getState()).toMatchObject({ status: 'at-node', currentNodeId: 'next' });
    expect(loopFrameIds(runner)).toEqual([]);
  });

  it.each([false, true])('completes after a snippet instead of reopening its picker (another loop in between: %s)', consecutive => {
    const destination = consecutive ? 'second' : 'tail';
    const runner = start([
      loop('first'), snippet('detail'),
      ...(consecutive ? [loop('second'), answer('preset')] : []),
      { ...box, id: 'tail', kind: 'question', fields: { questionText: 'Last question?' } },
      { ...box, id: 'final', kind: 'answer', fields: { answerText: 'Enter text', freeText: true } },
    ], [
      { id: 'begin', fromNodeId: 'start', toNodeId: 'first' },
      { id: 'add', fromNodeId: 'first', toNodeId: 'detail' },
      { id: 'continue', fromNodeId: 'detail', toNodeId: destination },
      { id: 'exit', fromNodeId: 'first', toNodeId: destination, isLoopExit: true },
      ...(consecutive ? [
        { id: 'accept', fromNodeId: 'second', toNodeId: 'preset' },
        { id: 'after-preset', fromNodeId: 'preset', toNodeId: 'tail' },
        { id: 'second-exit', fromNodeId: 'second', toNodeId: 'tail', isLoopExit: true },
      ] : []),
      { id: 'finish', fromNodeId: 'tail', toNodeId: 'final' },
    ]);

    expect(runner.chooseLoopBranch('add')).toBe(true);
    expect(runner.getState().status).toBe('awaiting-snippet-fill');
    runner.completeSnippet('Detail');
    if (consecutive) {
      expect(runner.getState()).toMatchObject({ status: 'awaiting-loop-pick', nodeId: 'second' });
      expect(loopFrameIds(runner)).toEqual(['second']);
      expect(runner.chooseLoopBranch('accept')).toBe(true);
    }
    expect(runner.getState()).toMatchObject({ status: 'at-node', currentNodeId: 'tail' });
    expect(loopFrameIds(runner)).toEqual([]);
    expect(runner.chooseAnswer('final', 'End')).toBe(true);
    expect(runner.getState()).toMatchObject({ status: 'complete', finalText: expect.stringContaining('End') });
  });

  it('keeps an enclosing loop whose exit leads elsewhere', () => {
    const runner = start([
      loop('outer'), loop('inner'), snippet('detail'),
      { ...box, id: 'tail', kind: 'question', fields: { questionText: 'Last question?' } }, answer('done'),
    ], [
      { id: 'begin', fromNodeId: 'start', toNodeId: 'outer' },
      { id: 'enter', fromNodeId: 'outer', toNodeId: 'inner' },
      { id: 'outer-exit', fromNodeId: 'outer', toNodeId: 'done', isLoopExit: true },
      { id: 'add', fromNodeId: 'inner', toNodeId: 'detail' },
      { id: 'continue', fromNodeId: 'detail', toNodeId: 'tail' },
      { id: 'inner-exit', fromNodeId: 'inner', toNodeId: 'tail', isLoopExit: true },
      { id: 'finish', fromNodeId: 'tail', toNodeId: 'done' },
    ]);

    expect(runner.chooseLoopBranch('enter')).toBe(true);
    expect(loopFrameIds(runner)).toEqual(['outer', 'inner']);
    expect(runner.chooseLoopBranch('add')).toBe(true);
    runner.completeSnippet('Detail');
    expect(runner.getState()).toMatchObject({ status: 'at-node', currentNodeId: 'tail' });
    expect(loopFrameIds(runner)).toEqual(['outer']);
  });
});
