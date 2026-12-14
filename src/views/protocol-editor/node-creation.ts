import type { RPNodeKind } from '../../graph/graph-model';
import type { ProtocolNodeRecord } from '../../protocol/protocol-document';
import { DEFAULT_NODE_HEIGHT, DEFAULT_NODE_WIDTH } from './geometry';

interface NodeKindDefault {
  kind: RPNodeKind;
  fields: Record<string, unknown>;
  color: string;
}

export const NODE_KIND_DEFAULTS: Record<string, NodeKindDefault> = {
  start: { kind: 'start', fields: {}, color: 'rgba(76, 175, 80, 0.28)' },
  question: { kind: 'question', fields: { questionText: '' }, color: 'rgba(33, 150, 243, 0.24)' },
  answer: { kind: 'answer', fields: { answerText: '', freeText: false }, color: 'rgba(255, 193, 7, 0.28)' },
  'text-block': { kind: 'text-block', fields: { content: '' }, color: 'rgba(255, 235, 59, 0.24)' },
  snippet: { kind: 'snippet', fields: {}, color: 'rgba(156, 39, 176, 0.24)' },
};

export function createEditorNode(kind: RPNodeKind | null, x: number, y: number, text?: string): ProtocolNodeRecord {
  const defaults = kind === null ? undefined : NODE_KIND_DEFAULTS[kind];
  return {
    id: `node-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    kind: defaults?.kind ?? null,
    x: Math.round(x), y: Math.round(y),
    width: DEFAULT_NODE_WIDTH, height: DEFAULT_NODE_HEIGHT,
    color: defaults?.color,
    text,
    fields: { ...defaults?.fields },
  };
}

export function edgeUid(): string {
  return `edge-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Append atomically with the edge, without opting legacy questions into ordered rendering. */
export function appendEdgeIdToOptionOrder(
  nodes: ProtocolNodeRecord[],
  sourceNodeId: string,
  edgeId: string,
): ProtocolNodeRecord[] {
  return nodes.map((n) => {
    if (n.id !== sourceNodeId || n.kind !== 'question') return n;
    const existingOrder = n.fields['optionOrder'];
    if (!Array.isArray(existingOrder)) return n;
    return {
      ...n,
      fields: { ...n.fields, optionOrder: [...existingOrder, edgeId] },
    };
  });
}
