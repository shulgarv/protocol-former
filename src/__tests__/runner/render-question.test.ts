import { describe, expect, it, vi } from 'vitest';
import type { ProtocolGraph, RPEdge, RPNode } from '../../graph/graph-model';
import {
  renderQuestionAtNode,
  type QuestionBranchHost,
} from '../../runner/render/render-question';
import type { RunnerOptionTarget } from '../../runner/option-target';
import {
  findByClass,
  makeEl,
  type MockEl,
} from './runner-renderer-host-fixtures';

const state = {
  status: 'at-node' as const,
  currentNodeId: 'q',
  accumulatedText: 'before',
  canStepBack: true,
  canRedo: false,
  undoStackSize: 0,
};

function asHtml(element: MockEl): HTMLElement {
  return element as unknown as HTMLElement;
}

function className(element: MockEl): string {
  return Array.from(element.classList).join(' ');
}

function baseNode(id: string, kind: RPNode['kind'], extra: Partial<RPNode> = {}): RPNode {
  return {
    id,
    kind,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    ...(kind === 'question' ? { questionText: 'Pick one' } : {}),
    ...(kind === 'answer' ? { answerText: 'Answer text' } : {}),
    ...(kind === 'text-block' ? { content: 'Text' } : {}),
    ...(kind === 'loop-start' ? { loopLabel: 'Loop', exitLabel: 'Exit' } : {}),
    ...(kind === 'loop-end' ? { loopStartId: 'loop' } : {}),
    ...extra,
  } as RPNode;
}

function graphFrom(nodes: RPNode[], edges: RPEdge[]): ProtocolGraph {
  const adjacency = new Map<string, string[]>();
  const reverseAdjacency = new Map<string, string[]>();
  for (const edge of edges) {
    adjacency.set(edge.fromNodeId, [
      ...(adjacency.get(edge.fromNodeId) ?? []),
      edge.toNodeId,
    ]);
    reverseAdjacency.set(edge.toNodeId, [
      ...(reverseAdjacency.get(edge.toNodeId) ?? []),
      edge.fromNodeId,
    ]);
  }
  return {
    canvasFilePath: 'test.rp.json',
    nodes: new Map(nodes.map((node) => [node.id, node])),
    edges,
    adjacency,
    reverseAdjacency,
    startNodeId: 'q',
  };
}

function groupedGraph(current: RPNode = baseNode('q', 'question')): ProtocolGraph {
  const nodes = [
    current,
    baseNode('a1', 'answer', {
      answerText: 'Raw answer',
      displayLabel: 'Shown answer',
    }),
    baseNode('s-file', 'snippet', {
      radiprotocol_snippetPath: 'Chest/report.json',
    }),
    baseNode('s-dir', 'snippet', { snippetLabel: 'Folder label' }),
    baseNode('q-labeled', 'question', { questionText: 'Labeled target' }),
    baseNode('q-fallback', 'question', { questionText: 'Fallback question' }),
    baseNode('q-id', 'question', { questionText: '   ' }),
  ];
  return graphFrom(nodes, [
    { id: 'e-answer', fromNodeId: current.id, toNodeId: 'a1' },
    { id: 'e-file', fromNodeId: current.id, toNodeId: 's-file' },
    { id: 'e-dir', fromNodeId: current.id, toNodeId: 's-dir' },
    { id: 'e-fallback', fromNodeId: current.id, toNodeId: 'q-fallback' },
    {
      id: 'e-labeled',
      fromNodeId: current.id,
      toNodeId: 'q-labeled',
      label: 'Direct label',
    },
    {
      id: 'e-id',
      fromNodeId: current.id,
      toNodeId: 'q-id',
      label: '   ',
    },
  ]);
}

interface HostHarness {
  host: QuestionBranchHost;
  registeredOptions: RunnerOptionTarget[];
  onChooseAnswer: ReturnType<typeof vi.fn>;
  onChooseSnippetBranch: ReturnType<typeof vi.fn>;
  onChooseQuestionBranch: ReturnType<typeof vi.fn>;
  renderError: ReturnType<typeof vi.fn>;
}

function hostHarness(): HostHarness {
  const onChooseAnswer = vi.fn();
  const onChooseSnippetBranch = vi.fn();
  const onChooseQuestionBranch = vi.fn();
  const renderError = vi.fn();
  const registeredOptions: RunnerOptionTarget[] = [];
  return {
    registeredOptions,
    host: {
      registerOption: (option) => registeredOptions.push(option),
      bindClick: (element, handler) => element.addEventListener('click', handler),
      renderError,
      onChooseAnswer,
      onChooseSnippetBranch,
      onChooseQuestionBranch,
    },
    onChooseAnswer,
    onChooseSnippetBranch,
    onChooseQuestionBranch,
    renderError,
  };
}

function render(
  runtimeGraph: ProtocolGraph | null,
  harness: HostHarness,
): { textZone: MockEl; actionZone: MockEl; result: ReturnType<typeof renderQuestionAtNode> } {
  const textZone = makeEl('div');
  const actionZone = makeEl('div');
  const result = renderQuestionAtNode(
    asHtml(textZone),
    asHtml(actionZone),
    runtimeGraph,
    state,
    harness.host,
  );
  return { textZone, actionZone, result };
}

describe('shared question branch renderer', () => {
  it('preserves grouped preset/question/snippet projection and callback identity', () => {
    const harness = hostHarness();
    const { textZone, actionZone, result } = render(groupedGraph(), harness);

    expect(result).toBe('rendered');
    expect(findByClass(textZone, 'rp-question-text')[0]?._text).toBe('Pick one');
    expect(actionZone.children.map(className)).toEqual([
      'rp-answer-list rp-stack',
      'rp-question-transition-list',
      'rp-snippet-branch-list',
    ]);
    expect(findByClass(actionZone, 'rp-answer-btn')[0]?._text).toBe('Shown answer');
    expect(findByClass(actionZone, 'rp-question-transition-btn').map((button) => button._text)).toEqual([
      'Fallback question',
      'Direct label',
      'q-id',
    ]);
    expect(findByClass(actionZone, 'rp-snippet-branch-btn').map((button) => button._text)).toEqual([
      '📄 report',
      '📁 Folder label',
    ]);

    findByClass(actionZone, 'rp-answer-btn')[0]!.dispatchEvent({ type: 'click' });
    for (const button of findByClass(actionZone, 'rp-question-transition-btn')) {
      button.dispatchEvent({ type: 'click' });
    }
    for (const button of findByClass(actionZone, 'rp-snippet-branch-btn')) {
      button.dispatchEvent({ type: 'click' });
    }

    expect(harness.onChooseAnswer.mock.calls[0]?.[0].id).toBe('a1');
    expect(harness.onChooseQuestionBranch.mock.calls.map((call) => call[0].id)).toEqual([
      'e-fallback',
      'e-labeled',
      'e-id',
    ]);
    expect(harness.onChooseSnippetBranch.mock.calls.map((call) => [
      call[0].id,
      call[1],
    ])).toEqual([
      ['s-file', true],
      ['s-dir', false],
    ]);
  });

  it('returns error/not-question for host-specific chrome handling', () => {
    const harness = hostHarness();
    expect(render(null, harness).result).toBe('error');
    expect(harness.renderError).toHaveBeenCalledWith([
      'Internal error: graph not loaded.',
    ]);

    const nonQuestion = groupedGraph(baseNode('q', 'text-block'));
    expect(render(nonQuestion, hostHarness()).result).toBe('not-question');
  });
});

describe('shared question renderer — numbered option registration', () => {
  it('registers every grouped option once, in render order', () => {
    const harness = hostHarness();
    const { actionZone } = render(groupedGraph(), harness);

    expect(harness.registeredOptions).toHaveLength(6);
    const registeredElements = harness.registeredOptions.map((option) => option.element);
    // Answers render first, then question transitions, then snippet branches.
    expect(className(registeredElements[0] as unknown as MockEl)).toContain('rp-answer-btn');
    expect(className(registeredElements[1] as unknown as MockEl)).toContain('rp-question-transition-btn');
    expect(className(registeredElements[4] as unknown as MockEl)).toContain('rp-snippet-branch-btn');
    const renderedButtons = findByClass(actionZone, 'rp-answer-btn')
      .concat(findByClass(actionZone, 'rp-question-transition-btn'))
      .concat(findByClass(actionZone, 'rp-snippet-branch-btn'));
    expect(registeredElements).toEqual(renderedButtons);
  });

  it('registers authored-order options in the authored sequence', () => {
    const harness = hostHarness();
    const options = [
      baseNode('q', 'question', {
        questionText: 'Pick one',
        optionOrder: ['e-snippet', 'e-answer', 'e-next'],
      }),
      baseNode('a1', 'answer', { answerText: 'Answer' }),
      baseNode('s-dir', 'snippet', { snippetLabel: 'Snippet' }),
      baseNode('q-fallback', 'question', { questionText: 'Next' }),
    ];
    const graph = graphFrom(options, [
      { id: 'e-answer', fromNodeId: 'q', toNodeId: 'a1' },
      { id: 'e-snippet', fromNodeId: 'q', toNodeId: 's-dir' },
      { id: 'e-next', fromNodeId: 'q', toNodeId: 'q-fallback' },
    ]);
    render(graph, harness);

    expect(harness.registeredOptions).toHaveLength(3);
    const classes = harness.registeredOptions.map((option) =>
      className(option.element as unknown as MockEl));
    expect(classes[0]).toContain('rp-snippet-branch-btn');
    expect(classes[1]).toContain('rp-answer-btn');
    expect(classes[2]).toContain('rp-question-transition-btn');
  });

  it('activates the same callback as the click', () => {
    const harness = hostHarness();
    render(groupedGraph(), harness);
    harness.registeredOptions[0]?.activate();
    expect(harness.onChooseAnswer).toHaveBeenCalledTimes(1);
  });
});
