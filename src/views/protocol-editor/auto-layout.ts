import dagre from 'dagre';
import type { ProtocolEdgeRecord } from '../../protocol/protocol-document';
import { normalizeNodeSize, type LayoutDirection, type Rect, type Size } from './geometry';

const SPACING = {
  LR: { nodesep: 96, ranksep: 152, edgesep: 32 },
  TB: { nodesep: 112, ranksep: 144, edgesep: 36 },
};

/** Compute centered world rectangles; the view measures nodes and persists the result. */
export function layoutProtocolNodes(
  nodes: readonly (Size & { id: string })[],
  edges: readonly Pick<ProtocolEdgeRecord, 'fromNodeId' | 'toNodeId'>[],
  measurements: ReadonlyMap<string, Size>,
  direction: LayoutDirection,
): Map<string, Rect> {
  const graph = new dagre.graphlib.Graph({ compound: false });
  graph.setGraph({ rankdir: direction, ...SPACING[direction], marginx: 64, marginy: 64 });
  graph.setDefaultEdgeLabel(() => ({}));

  for (const node of nodes) {
    const size = measurements.get(node.id) ?? normalizeNodeSize(node);
    // Dagre writes center positions into the labels it was given.
    graph.setNode(node.id, { ...size });
  }
  for (const { fromNodeId, toNodeId } of edges) {
    if (graph.hasNode(fromNodeId) && graph.hasNode(toNodeId)) graph.setEdge(fromNodeId, toNodeId);
  }

  dagre.layout(graph);

  const result = new Map<string, Rect>();
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const node of nodes) {
    const position = graph.node(node.id);
    if (position === undefined) continue;
    const { width, height } = position;
    const x = position.x - width / 2;
    const y = position.y - height / 2;
    result.set(node.id, { x, y, width, height });
    if (x < minX) minX = x;
    if (x + width > maxX) maxX = x + width;
    if (y < minY) minY = y;
    if (y + height > maxY) maxY = y + height;
  }
  const shiftX = Number.isFinite(minX) && Number.isFinite(maxX) ? (minX + maxX) / 2 : 0;
  const shiftY = Number.isFinite(minY) && Number.isFinite(maxY) ? (minY + maxY) / 2 : 0;
  for (const rect of result.values()) {
    rect.x = Math.round(rect.x - shiftX);
    rect.y = Math.round(rect.y - shiftY);
  }
  return result;
}
