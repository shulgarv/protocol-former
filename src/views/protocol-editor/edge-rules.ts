import type { ProtocolDocumentV1, ProtocolEdgeRecord, ProtocolNodeRecord } from '../../protocol/protocol-document';

/** A typed snippet caption also names its target, except when it labels a loop exit. */
export function applyEdgeEdit(doc: ProtocolDocumentV1, edit: ProtocolEdgeRecord): ProtocolDocumentV1 {
  const source = doc.nodes.find(node => node.id === edit.fromNodeId);
  const target = doc.nodes.find(node => node.id === edit.toNodeId);
  const label = edit.label ?? defaultProtocolEditorEdgeLabelForTarget(target);
  const visible = shouldDisplayProtocolEditorEdgeLabel({ ...edit, label }, source, target);
  const edges = doc.edges.map(edge => edge.id === edit.id ? {
    ...edge,
    fromNodeId: edit.fromNodeId,
    toNodeId: edit.toNodeId,
    isLoopExit: edit.isLoopExit,
    label: visible ? label : undefined,
  } : edge);
  const nodes = doc.nodes.map(node => {
    if (node !== target || node.kind !== 'snippet' || edit.label === undefined || edit.isLoopExit) return node;
    return { ...node, text: edit.label, fields: { ...node.fields, snippetLabel: edit.label } };
  });
  return { ...doc, nodes, edges };
}

export function normalizeProtocolEditorEdgeLabel(label: string): string | undefined {
  const trimmed = label.trim();
  return trimmed === '' ? undefined : trimmed;
}

export function displayProtocolEditorEdgeLabel(label: string | undefined): string {
  return (label ?? '').trim();
}

export function defaultProtocolEditorEdgeLabelForTarget(node: ProtocolNodeRecord | undefined): string | undefined {
  if (node === undefined) return undefined;
  const candidates = node.kind === 'answer'
    ? [node.fields['displayLabel'], node.fields['answerText'], node.text]
    : node.kind === 'snippet'
      ? [node.fields['snippetLabel'], node.text]
      : [];
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim() !== '') return candidate.trim();
  }
  return undefined;
}

export function shouldAutoRefreshProtocolEditorEdgeLabel(
  currentLabel: string | undefined,
  previousAutoLabel: string | undefined,
): boolean {
  const currentTrim = currentLabel?.trim() || undefined;
  const previousTrim = previousAutoLabel?.trim() || undefined;
  return currentTrim === undefined || currentTrim === previousTrim;
}

export function shouldDisplayProtocolEditorEdgeLabel(
  edge: ProtocolEdgeRecord,
  fromNode: ProtocolNodeRecord | undefined,
  toNode: ProtocolNodeRecord | undefined,
): boolean {
  if (toNode?.kind === 'answer' || toNode?.kind === 'snippet') {
    const effectiveLabel = deriveProtocolEditorEdgeLabel(toNode, edge.label);
    return effectiveLabel !== undefined && effectiveLabel.trim() !== '';
  }
  // A looped-question exit edge carries a user-authored label that must be preserved
  // regardless of the target node kind (the runner dispatches via edge.isLoopExit).
  if (fromNode?.kind === 'question' && fromNode.fields['loop'] === true && edge.isLoopExit === true) {
    return true;
  }
  // Ordinary Question-to-Question edges may carry authored transition captions.
  // Looped-question body labels remain hidden; loop exits are handled above.
  if (
    fromNode?.kind === 'question' &&
    fromNode.fields['loop'] !== true &&
    toNode?.kind === 'question'
  ) {
    return edge.label !== undefined && edge.label.trim() !== '';
  }
  return false;
}

export function deriveProtocolEditorEdgeLabel(
  targetNode: ProtocolNodeRecord | undefined,
  currentLabel: string | undefined,
): string | undefined {
  if (currentLabel !== undefined && currentLabel.trim() !== '') return currentLabel;
  return defaultProtocolEditorEdgeLabelForTarget(targetNode);
}

export function canCreateProtocolEditorEdge(
  edges: Pick<ProtocolEdgeRecord, 'fromNodeId' | 'toNodeId'>[],
  fromNodeId: string,
  toNodeId: string,
): 'ok' | 'self' | 'duplicate' {
  if (fromNodeId === toNodeId) return 'self';
  if (edges.some((edge) => edge.fromNodeId === fromNodeId && edge.toNodeId === toNodeId)) return 'duplicate';
  return 'ok';
}

export function removeProtocolEditorEdge(
  edges: ProtocolEdgeRecord[],
  edgeId: string,
): ProtocolEdgeRecord[] {
  return edges.filter((edge) => edge.id !== edgeId);
}

export function createEditorEdge(
  id: string,
  fromNodeId: string,
  toNodeId: string,
  nodes: ProtocolNodeRecord[],
): ProtocolEdgeRecord {
  const source = nodes.find(node => node.id === fromNodeId);
  const target = nodes.find(node => node.id === toNodeId);
  const label = defaultProtocolEditorEdgeLabelForTarget(target);
  const edge = { id, fromNodeId, toNodeId, label };
  return shouldDisplayProtocolEditorEdgeLabel(edge, source, target) ? edge : { ...edge, label: undefined };
}
