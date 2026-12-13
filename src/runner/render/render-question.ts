import { orderedOutgoingEdges } from '../../graph/edge-order';
import type { AnswerNode, ProtocolGraph, RPEdge, SnippetNode } from '../../graph/graph-model';
import { nodeLabel } from '../../graph/node-label';
import { createButton } from '../../utils/dom-helpers';
import type { AtNodeState } from '../runner-state';
import { isFileBoundSnippetNode, snippetBranchLabel } from '../snippet-label';
import { OptionRenderer, type OptionHost } from './render-options';

type RenderQuestionResult = 'rendered' | 'not-question' | 'error';

export interface QuestionBranchHost extends OptionHost {
  onSubmitFreeText(answerNode: AnswerNode, value: string): void | Promise<void>;
  onChooseAnswer(answerNode: AnswerNode): void | Promise<void>;
  onChooseSnippetBranch(snippetNode: SnippetNode, isFileBound: boolean): void | Promise<void>;
  onChooseQuestionBranch(edge: RPEdge): void | Promise<void>;
}

export function renderQuestionAtNode(
  textZone: HTMLElement,
  actionZone: HTMLElement,
  graph: ProtocolGraph | null,
  state: AtNodeState,
  host: QuestionBranchHost,
): RenderQuestionResult {
  if (graph === null) {
    host.renderError(['Internal error: graph not loaded.']);
    return 'error';
  }
  const node = graph.nodes.get(state.currentNodeId);
  if (node === undefined) {
    host.renderError([`Node "${state.currentNodeId}" not found in graph.`]);
    return 'error';
  }

  const options = new OptionRenderer(host);
  const createList = ({ cls, withMargin = true }: { cls: string; withMargin?: boolean }): HTMLElement => {
    const group = actionZone.createDiv({ cls });
    if (withMargin) group.setCssProps({ 'margin-top': 'var(--size-4-3)' });
    return group;
  };
  const appendAnswer = (parent: HTMLElement, answer: AnswerNode): void => {
    if (answer.freeText === true) {
      options.addFreeText(parent, answer, (value) => host.onSubmitFreeText(answer, value));
      return;
    }
    const button = createButton(parent, {
      cls: 'rp-answer-btn',
      text: answer.displayLabel ?? answer.answerText,
    });
    options.bindButton(button, () => host.onChooseAnswer(answer));
  };
  const appendTransition = (parent: HTMLElement, edge: RPEdge): void => {
    const target = graph.nodes.get(edge.toNodeId);
    const fallback = target === undefined ? edge.toNodeId : nodeLabel(target).trim() || edge.toNodeId;
    const button = createButton(parent, {
      cls: 'rp-question-transition-btn',
      text: edge.label?.trim() ? edge.label : fallback,
    });
    options.bindButton(button, () => host.onChooseQuestionBranch(edge));
  };
  const appendSnippet = (parent: HTMLElement, snippet: SnippetNode): void => {
    const isFileBound = isFileBoundSnippetNode(snippet);
    const button = createButton(parent, {
      cls: 'rp-snippet-branch-btn',
      text: snippetBranchLabel(snippet),
    });
    options.bindButton(button, () => host.onChooseSnippetBranch(snippet, isFileBound));
  };

  // An explicit start at a free-text answer uses the same row as a question branch.
  if (node.kind === 'answer' && node.freeText === true) {
    appendAnswer(createList({ cls: 'rp-answer-list rp-stack' }), node);
    options.requestFocus();
    return 'rendered';
  }
  if (node.kind !== 'question') return 'not-question';
  textZone.createEl('p', { text: node.questionText, cls: 'rp-question-text' });

  // An authored order interleaves all option kinds in one stack.
  if (node.optionOrder !== undefined) {
    const edges = orderedOutgoingEdges(graph, state.currentNodeId);
    if (edges.length > 0) {
      const group = createList({ cls: 'rp-option-list rp-stack' });
      for (const edge of edges) {
        const target = graph.nodes.get(edge.toNodeId);
        if (target?.kind === 'answer') appendAnswer(group, target);
        else if (target?.kind === 'question') appendTransition(group, edge);
        else if (target?.kind === 'snippet') appendSnippet(group, target);
      }
    }
    options.requestFocus();
    return 'rendered';
  }

  // Default grouping uses adjacency order for answers and snippets. Question
  // transitions retain edge identity and labels even for parallel edges.
  const answers: AnswerNode[] = [];
  const snippets: SnippetNode[] = [];
  for (const id of graph.adjacency.get(state.currentNodeId) ?? []) {
    const target = graph.nodes.get(id);
    if (target?.kind === 'answer') answers.push(target);
    else if (target?.kind === 'snippet') snippets.push(target);
  }
  if (answers.length > 0) {
    const group = createList({ cls: 'rp-answer-list rp-stack' });
    for (const answer of answers) appendAnswer(group, answer);
  }
  const transitions = graph.edges.filter(edge => edge.fromNodeId === state.currentNodeId
    && graph.nodes.get(edge.toNodeId)?.kind === 'question');
  if (transitions.length > 0) {
    const group = createList({ cls: 'rp-question-transition-list', withMargin: answers.length === 0 });
    for (const edge of transitions) appendTransition(group, edge);
  }
  if (snippets.length > 0) {
    const group = createList({ cls: 'rp-snippet-branch-list', withMargin: answers.length === 0 });
    for (const snippet of snippets) appendSnippet(group, snippet);
  }
  options.requestFocus();
  return 'rendered';
}
