import { isLegacyFreeTextAnswer, type ProtocolDocumentV1, type ProtocolNodeRecord } from '../../protocol/protocol-document';

/** Only follow exclusive children. A merge, entry point or warning starts a new
 * tree. A disconnected cycle has no root and stays visible (and unfoldable). */
export function projectBranches(doc: ProtocolDocumentV1, folded: ReadonlySet<string>) {
  const parent = new Map<string, string | null>();
  for (const { fromNodeId, toNodeId } of doc.edges) {
    parent.set(toNodeId, parent.has(toNodeId) ? null : fromNodeId);
  }
  const children = new Map<string, ProtocolNodeRecord[]>();
  const queue: ProtocolNodeRecord[] = [];
  for (const node of doc.nodes) {
    const source = parent.get(node.id);
    if (!source || node.kind === 'start' || node.fields['startPointEnabled'] === true || isLegacyFreeTextAnswer(node)) {
      queue.push(node);
    } else {
      const siblings = children.get(source) ?? [];
      siblings.push(node);
      children.set(source, siblings);
    }
  }

  const hidden = new Set<string>();
  const counts = new Map<string, number>();
  for (const node of queue) {
    const next = children.get(node.id);
    if (!next) continue;
    children.delete(node.id);
    for (const child of next) {
      const option = node.kind === 'question' && child.kind === 'answer';
      if (option) counts.set(node.id, (counts.get(node.id) ?? 0) + 1);
      if (hidden.has(node.id) || (option && folded.has(node.id))) hidden.add(child.id);
      queue.push(child);
    }
  }
  return { hidden, counts };
}

export function visibleBranches(doc: ProtocolDocumentV1, hidden: ReadonlySet<string>): ProtocolDocumentV1 {
  if (!hidden.size) return doc;
  return {
    ...doc,
    nodes: doc.nodes.filter(node => !hidden.has(node.id)),
    edges: doc.edges.filter(edge => !hidden.has(edge.fromNodeId) && !hidden.has(edge.toNodeId)),
  };
}
