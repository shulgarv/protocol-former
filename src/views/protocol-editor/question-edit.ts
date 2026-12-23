import { orderedOutgoingEdges } from '../../graph/edge-order';
import type { ProtocolGraph, QuestionNode, RPEdge, RPNode } from '../../graph/graph-model';
import { nodeLabel } from '../../graph/node-label';
import { snippetBranchLabel } from '../../runner/snippet-label';
import { assertNoTraversal } from '../../library/library-paths';
import type { ProtocolDocumentV1, ProtocolNodeRecord } from '../../protocol/protocol-document';
import { appendEdgeIdToOptionOrder, createEditorNode, edgeUid } from './node-creation';

export type NewOption = (
  | { kind: 'answer'; answerText: string }
  | { kind: 'snippet'; target: 'file' | 'folder'; relativePath: string }
) & { label: string; nextId: string | null };

export interface QuestionEdit {
  questionText: string;
  labels: Map<string, string>; // outgoing edge id → edited caption
  removeIds: Set<string>;
  additions: NewOption[];
}

/** Transitions and loop exits use edge captions, not the destination's name. */
export function optionCaption(question: QuestionNode, edge: RPEdge, node: RPNode) {
  if ((question.loop && edge.isLoopExit)
    || (!question.loop && node.kind === 'question')) {
    return { field: 'edge', label: edge.label?.trim() || nodeLabel(node) };
  }
  if (node.kind === 'answer') return { field: 'displayLabel', label: node.displayLabel ?? node.answerText };
  if (node.kind === 'snippet') {
    const caption = question.loop ? nodeLabel(node) : snippetBranchLabel(node);
    return { field: 'snippetLabel', label: node.snippetLabel || caption.replace(/^[📄📁] /u, '') };
  }
  if (node.kind === 'question' && node.id !== question.id) return { field: 'questionText', label: node.questionText };
  return { field: null, label: nodeLabel(node) };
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
  const { questionText, labels, removeIds, additions } = edit;
  const source = doc.nodes.find(n => n.id === question.id);
  if (source?.kind !== 'question') throw new Error('Missing question');
  const removable = new Set(removableNodes(graph, question).map(node => node.id));
  for (const id of removeIds) if (!removable.has(id)) throw new Error('Invalid deletion');
  const removed = new Set(doc.edges.filter(e => removeIds.has(e.toNodeId) || removeIds.has(e.fromNodeId)).map(e => e.id));
  const changes = new Map<string, { field: string; label: string }>();
  if (questionText !== question.questionText) changes.set(question.id, { field: 'questionText', label: questionText });
  const edges = doc.edges.filter(edge => !removed.has(edge.id)).map(edge => {
    const label = labels.get(edge.id)?.trim();
    if (!label || edge.fromNodeId !== question.id) return edge;
    const target = graph.nodes.get(edge.toNodeId)!;
    const caption = optionCaption(question, edge, target);
    if (!caption.field) throw new Error('Invalid option');
    if (caption.field === 'edge') return { ...edge, label };
    changes.set(target.id, { field: caption.field, label });
    // Keep auto-generated edge labels in sync, preserving custom edge text.
    return edge.label === caption.label ? { ...edge, label } : edge;
  });
  const nodes = doc.nodes.filter(n => !removeIds.has(n.id)).map(node => {
    const change = changes.get(node.id);
    const order = node.fields['optionOrder'];
    const prune = node === source && removed.size && Array.isArray(order);
    if (!change && !prune) return node;
    const fields = { ...node.fields };
    if (prune) fields['optionOrder'] = order.filter(id => !removed.has(id));
    if (change) fields[change.field] = change.label;
    // An answer's raw text may be its report payload. Only change its display label.
    if (change && change.field !== 'displayLabel') return { ...node, fields, text: change.label };
    return { ...node, fields };
  });
  const updated = { ...doc, nodes, edges, updatedAt: new Date().toISOString() };
  const routes = questionContinuations(graph, question);
  for (const option of additions) {
    if (option.nextId !== null && (!routes.includes(option.nextId) || removeIds.has(option.nextId))) {
      throw new Error('Invalid continuation');
    }
    appendQuestionOption(updated, source, option);
  }
  return updated;
}

/** Mutates a working copy with its own edge array; callers validate continuations. */
export function appendQuestionOption(doc: ProtocolDocumentV1, source: ProtocolNodeRecord, option: NewOption): void {
  const label = option.label.trim();
  const node = createEditorNode(option.kind, 0, 0);
  if (option.kind === 'answer') {
    node.text = option.answerText;
    node.fields = { answerText: option.answerText, displayLabel: label || undefined };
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
  const edge = { id: edgeUid(), fromNodeId: source.id, toNodeId: node.id, label: label || node.text || undefined };
  doc.nodes = appendEdgeIdToOptionOrder([...doc.nodes, node], source.id, edge.id);
  doc.edges.push(edge);
  if (option.nextId !== null) doc.edges.push({ id: edgeUid(), fromNodeId: node.id, toNodeId: option.nextId });
}
