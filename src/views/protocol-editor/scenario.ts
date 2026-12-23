import { isLegacyFreeTextAnswer, type ProtocolDocumentV1, type ProtocolEdgeRecord, type ProtocolNodeRecord } from '../../protocol/protocol-document';
import { defaultProtocolEditorEdgeLabelForTarget, shouldAutoRefreshProtocolEditorEdgeLabel } from './edge-rules';
import { applyNodeEdit, withNodeFields } from './node-edit';
import { orderItemsByOptionOrder } from './option-order';
import type { Rect } from './geometry';

/** Determine ownership against the full graph, never against a folded subset. */
export function scenarioGroups(doc: ProtocolDocumentV1) {
  const nodes = new Map(doc.nodes.map(node => [node.id, node]));
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, ProtocolEdgeRecord[]>();
  for (const edge of doc.edges) {
    incoming.set(edge.toNodeId, (incoming.get(edge.toNodeId) ?? 0) + 1);
    const edges = outgoing.get(edge.fromNodeId) ?? [];
    edges.push(edge);
    outgoing.set(edge.fromNodeId, edges);
  }
  const groups = new Map<string, ProtocolNodeRecord[]>();
  const owners = new Map<string, string>();
  for (const question of doc.nodes) {
    if (question.kind !== 'question' || question.fields['loop'] === true) continue;
    const order = question.fields['optionOrder'];
    const edges = orderItemsByOptionOrder(outgoing.get(question.id) ?? [], Array.isArray(order) ? order : undefined);
    const rows: ProtocolNodeRecord[] = [];
    for (const edge of edges) {
      const answer = nodes.get(edge.toNodeId);
      if (answer?.kind !== 'answer' || edge.isLoopExit || isLegacyFreeTextAnswer(answer)) continue;
      if (incoming.get(answer.id) !== 1 || (outgoing.get(answer.id)?.length ?? 0) > 1) continue;
      if (answer.fields['startPointEnabled'] === true || !shouldAutoRefreshProtocolEditorEdgeLabel(edge.label, defaultProtocolEditorEdgeLabelForTarget(answer))) continue;
      rows.push(answer);
      owners.set(answer.id, question.id);
    }
    if (rows.length) groups.set(question.id, rows);
  }
  return { groups, owners };
}

/** Pack only the screen projection. Never persist a row's position or a card's
 * measured expansion as authored geometry. */
export function reserveCardSpace(nodes: readonly ProtocolNodeRecord[], sizes: ReadonlyMap<string, Rect>) {
  const placed = new Map<string, Rect>();
  const occupied: Rect[] = [];
  for (const node of [...nodes].sort((a, b) => a.y - b.y)) {
    const { x, y, width, height } = sizes.get(node.id) ?? node;
    const rect = { x, y, width, height };
    for (const other of occupied) {
      if (other.y >= rect.y + height + 16) break;
      if (x < other.x + other.width && x + width > other.x) {
        rect.y = Math.max(rect.y, other.y + other.height + 16);
      }
    }
    const after = occupied.findIndex(other => other.y > rect.y);
    if (after < 0) occupied.push(rect);
    else occupied.splice(after, 0, rect);
    placed.set(node.id, rect);
  }
  return placed;
}

export function scenarioOverview(doc: ProtocolDocumentV1, owners: ReadonlyMap<string, string>, sizes: ReadonlyMap<string, Rect>) {
  return {
    nodes: doc.nodes.filter(node => !owners.has(node.id)).map(node => ({ ...node, ...sizes.get(node.id) })),
    edges: doc.edges.filter(edge => !owners.has(edge.toNodeId)).map(edge => ({
      ...edge, fromNodeId: owners.get(edge.fromNodeId) ?? edge.fromNodeId,
    })),
  };
}

export function inlineValues(node: ProtocolNodeRecord) {
  const fields = node.fields;
  const label = fields['displayLabel'] ?? fields['radiprotocol_displayLabel'];
  const text = node.kind === 'question' ? fields['questionText'] : fields['answerText'] ?? fields['radiprotocol_answerText'];
  return { label: typeof label === 'string' ? label : '', text: typeof text === 'string' ? text : node.text ?? '' };
}

/** Merge into the locked revision, refusing to overwrite newer authored text. */
export function applyInlineEdit(doc: ProtocolDocumentV1, original: ProtocolNodeRecord, values: ReturnType<typeof inlineValues>, owner?: string) {
  const current = doc.nodes.find(node => node.id === original.id);
  if (!current || current.kind !== original.kind) return null;
  const initial = inlineValues(original);
  const latest = inlineValues(current);
  if (latest.text !== initial.text || latest.label !== initial.label) return null;
  const fields = { ...current.fields };
  if (current.kind === 'question') {
    fields['questionText'] = values.text;
  } else {
    if (!owner || scenarioGroups(doc).owners.get(current.id) !== owner) return null;
    delete fields['radiprotocol_displayLabel'];
    delete fields['radiprotocol_answerText'];
    fields['displayLabel'] = values.label.trim() || undefined;
    fields['answerText'] = values.text;
  }
  return applyNodeEdit(doc, { type: 'save', node: withNodeFields(current, fields) });
}
