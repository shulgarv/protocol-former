import type { ProtocolDocumentV1, ProtocolNodeRecord } from '../../protocol/protocol-document';
import { defaultProtocolEditorEdgeLabelForTarget, shouldAutoRefreshProtocolEditorEdgeLabel } from './edge-rules';
import { appendQuestionOption } from './question-edit';

export interface AnswerDraft {
  label: string;
  answerText: string;
}

export type NodeEdit = { type: 'save'; node: ProtocolNodeRecord; answers?: AnswerDraft[] } | { type: 'delete'; id: string };

const titleFields: Partial<Record<NonNullable<ProtocolNodeRecord['kind']>, string>> = {
  question: 'questionText',
  answer: 'answerText',
  'text-block': 'content',
  snippet: 'snippetLabel',
};

export function withNodeFields(node: ProtocolNodeRecord, fields: ProtocolNodeRecord['fields']): ProtocolNodeRecord {
  const key = node.kind === null ? undefined : titleFields[node.kind];
  const title = key === undefined ? undefined : fields[key];
  return typeof title === 'string' ? { ...node, fields, text: title } : { ...node, fields };
}

/** Apply to the locked document, not the snapshot used to populate the dialog. */
export function applyNodeEdit(doc: ProtocolDocumentV1, edit: NodeEdit): ProtocolDocumentV1 {
  if (edit.type === 'delete') {
    return {
      ...doc,
      nodes: doc.nodes.filter(node => node.id !== edit.id),
      edges: doc.edges.filter(edge => edge.fromNodeId !== edit.id && edge.toNodeId !== edit.id),
    };
  }

  const { node } = edit;
  if (edit.answers?.length) {
    const source = doc.nodes.find(candidate => candidate.id === node.id);
    if (source?.kind !== 'question' || node.kind !== 'question') throw new Error('Missing question');
    const question = { ...source, text: node.text, fields: node.fields };
    const updated = { ...doc, nodes: doc.nodes.map(n => n === source ? question : n), edges: [...doc.edges] };
    for (const answer of edit.answers) {
      appendQuestionOption(updated, question, { ...answer, kind: 'answer', nextId: null });
    }
    return updated;
  }
  const nodes = doc.nodes.map(candidate => candidate.id === node.id ? node : candidate);
  if (node.kind !== 'answer' && node.kind !== 'snippet') return { ...doc, nodes };

  // For answer/snippet targets the default label is already non-blank or undefined.
  const previous = defaultProtocolEditorEdgeLabelForTarget(doc.nodes.find(candidate => candidate.id === node.id));
  const label = defaultProtocolEditorEdgeLabelForTarget(node);
  const edges = doc.edges.map(edge => {
    if (edge.toNodeId !== node.id || !shouldAutoRefreshProtocolEditorEdgeLabel(edge.label, previous)) return edge;
    return { ...edge, label };
  });
  return { ...doc, nodes, edges };
}
