import { orderedOutgoingEdges } from '../../graph/edge-order';
import type { ProtocolGraph, QuestionNode } from '../../graph/graph-model';
import { assertNoTraversal } from '../../library/library-paths';
import type { ProtocolDocumentV1, ProtocolNodeRecord } from '../../protocol/protocol-document';
import { appendEdgeIdToOptionOrder, createEditorNode, edgeUid } from './node-creation';

export interface QuestionEdit {
  questionText: string;
  removeId?: string;
  option?: (
    | { kind: 'answer'; answerText: string; freeText: boolean }
    | { kind: 'snippet'; target: 'file' | 'folder'; relativePath: string }
  ) & { label: string; nextId: string | null };
}

/** Ignore editor-only changes, but never splice an unrelated graph into live history. */
export function questionEditRevision(doc: ProtocolDocumentV1): string {
  return JSON.stringify([doc.id, doc.nodes.map(n => [n.id, n.kind, n.text, n.fields]), doc.edges]);
}

/** Reuse the step *after* a sibling, not the sibling's text. A loop body can simply dead-end. */
export function questionContinuations(graph: ProtocolGraph, question: QuestionNode): (string | null)[] {
  if (question.loop) return [null];
  const targets = new Set<string | null>();
  for (const edge of orderedOutgoingEdges(graph, question.id)) {
    const node = graph.nodes.get(edge.toNodeId);
    if (node?.kind === 'question') targets.add(node.id);
    if (node?.kind === 'answer' || node?.kind === 'snippet') {
      targets.add(graph.adjacency.get(node.id)?.[0] ?? null);
    }
  }
  return [...targets];
}

function placeOption(doc: ProtocolDocumentV1, source: ProtocolNodeRecord, option: ProtocolNodeRecord): void {
  const vertical = doc.layoutDirection === 'TB';
  option.x = source.x + (vertical ? 0 : source.width + 80);
  option.y = source.y + (vertical ? source.height + 80 : 0);
  // Slide along the sibling axis without moving any authored node.
  const axis = vertical ? 'x' : 'y';
  const size = vertical ? 'width' : 'height';
  for (const node of [...doc.nodes].sort((a, b) => a[axis] - b[axis])) {
    if (option.x < node.x + node.width + 24 && option.x + option.width + 24 > node.x
      && option.y < node.y + node.height + 24 && option.y + option.height + 24 > node.y) {
      option[axis] = node[axis] + node[size] + 24;
    }
  }
}

/** Only direct, unshared children may be removed. Never prune a subtree implicitly. */
export function removableNodes(graph: ProtocolGraph, question: QuestionNode) {
  const incoming = new Map<string, number>();
  for (const edge of graph.edges) incoming.set(edge.toNodeId, (incoming.get(edge.toNodeId) ?? 0) + 1);
  return orderedOutgoingEdges(graph, question.id).flatMap(edge => {
    const node = graph.nodes.get(edge.toNodeId);
    return node && node.id !== question.id && node.kind !== 'start' && incoming.get(node.id) === 1 ? [node] : [];
  });
}

export function applyQuestionEdit(
  doc: ProtocolDocumentV1, graph: ProtocolGraph, question: QuestionNode, edit: QuestionEdit,
): ProtocolDocumentV1 {
  const { questionText, option } = edit;
  const source = doc.nodes.find(n => n.id === question.id);
  if (source?.kind !== 'question') throw new Error('Missing question');
  const nodes = doc.nodes.map(n => n !== source || questionText === question.questionText ? n : {
    ...n, text: questionText, fields: { ...n.fields, questionText },
  });
  const updated = { ...doc, nodes, updatedAt: new Date().toISOString() };
  const removeId = edit.removeId;
  if (removeId !== undefined) {
    if (option || !removableNodes(graph, question).some(node => node.id === removeId)) throw new Error('Invalid deletion');
    const removed = new Set(doc.edges.filter(e => e.toNodeId === removeId || e.fromNodeId === removeId).map(e => e.id));
    updated.edges = doc.edges.filter(edge => !removed.has(edge.id));
    updated.nodes = nodes.filter(node => node.id !== removeId).map(node => {
      const order = node.fields['optionOrder'];
      if (node.id !== question.id || !Array.isArray(order)) return node;
      return { ...node, fields: { ...node.fields, optionOrder: order.filter(id => !removed.has(id)) } };
    });
    return updated;
  }
  if (option === undefined) return updated;
  if (option.nextId !== null && !questionContinuations(graph, question).includes(option.nextId)) {
    throw new Error('Invalid continuation');
  }
  const label = option.label.trim();
  const node = createEditorNode(option.kind, 0, 0);
  if (option.kind === 'answer') {
    node.text = option.answerText;
    node.fields = { answerText: option.answerText, freeText: option.freeText, displayLabel: label || undefined };
  } else {
    const path = assertNoTraversal(option.relativePath);
    if (!path || (option.target === 'file' && !/\.md$/i.test(path))) throw new Error('Invalid snippet path');
    node.text = label || path.split('/').pop()?.replace(/\.md$/i, '');
    node.fields = {
      snippetLabel: label || (option.target === 'folder' ? node.text : undefined),
      [option.target === 'file' ? 'snippetPath' : 'subfolderPath']: path,
    };
  }
  placeOption(doc, source, node);
  const edge = { id: edgeUid(), fromNodeId: question.id, toNodeId: node.id, label: label || node.text || undefined };
  updated.nodes = appendEdgeIdToOptionOrder([...nodes, node], question.id, edge.id);
  updated.edges = [...doc.edges, edge];
  if (option.nextId !== null) {
    updated.edges.push({ id: edgeUid(), fromNodeId: node.id, toNodeId: option.nextId });
  }
  return updated;
}
