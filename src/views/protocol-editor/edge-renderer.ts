import type { ProtocolDocumentV1, ProtocolEdgeRecord, ProtocolNodeRecord } from '../../protocol/protocol-document';
import { protocolEditorEdgeRoute } from './edge-routing';
import { deriveProtocolEditorEdgeLabel, displayProtocolEditorEdgeLabel, shouldDisplayProtocolEditorEdgeLabel } from './edge-rules';
import {
  inputPortSide, outputPortSide, MIN_NODE_HEIGHT, MIN_NODE_WIDTH, portAnchor, surfaceToWorld, worldToSurface,
  type LayoutDirection, type Point, type PortSide, type Rect,
} from './geometry';

function measuredPortAnchor(nodeEl: HTMLElement, side: PortSide): Point {
  const point = surfaceToWorld({ x: parseFloat(nodeEl.style.left || '0'), y: parseFloat(nodeEl.style.top || '0') });
  return portAnchor({
    ...point,
    width: Math.max(MIN_NODE_WIDTH, nodeEl.offsetWidth),
    height: Math.max(MIN_NODE_HEIGHT, nodeEl.offsetHeight),
  }, side);
}

interface EdgeActions {
  editLabel: string;
  output?(node: ProtocolNodeRecord): Point | undefined;
  register(edge: ProtocolEdgeRecord, group: SVGGElement): void;
  edit(edge: ProtocolEdgeRecord): void;
  remove(id: string): void;
}

type Route = ReturnType<typeof protocolEditorEdgeRoute>;

function visitEdges(
  doc: ProtocolDocumentV1, direction: LayoutDirection,
  anchor: (node: ProtocolNodeRecord, side: PortSide) => Point,
  visit: (edge: ProtocolEdgeRecord, route: Route, from: ProtocolNodeRecord, to: ProtocolNodeRecord) => void,
): void {
  const nodeById = new Map(doc.nodes.map(node => [node.id, node]));
  const outputSide = outputPortSide(direction);
  const inputSide = inputPortSide(direction);
  for (const edge of doc.edges) {
    const from = nodeById.get(edge.fromNodeId);
    const to = nodeById.get(edge.toNodeId);
    if (from === undefined || to === undefined) continue;
    const source = worldToSurface(anchor(from, outputSide));
    const target = worldToSurface(anchor(to, inputSide));
    visit(edge, protocolEditorEdgeRoute(source.x, source.y, target.x, target.y, direction), from, to);
  }
}

export function renderEditorEdges(
  svg: SVGSVGElement, doc: ProtocolDocumentV1, direction: LayoutDirection,
  elements: ReadonlyMap<string, HTMLElement>, actions: EdgeActions,
): void {
  svg.empty();
  const anchor = (node: ProtocolNodeRecord, side: PortSide) => {
    const output = side === outputPortSide(direction) ? actions.output?.(node) : undefined;
    if (output) return output;
    const element = elements.get(node.id);
    return element ? measuredPortAnchor(element, side) : portAnchor(node, side);
  };
  visitEdges(doc, direction, anchor, (edge, route, from, to) => {
    const isLoopExit = edge.isLoopExit === true;
    const group = svg.createSvg('g', {
      attr: {
        class: 'rp-protocol-editor-edge-group',
        'data-edge-id': edge.id,
        role: 'button',
        tabindex: '0',
        'aria-label': actions.editLabel,
      },
    }) as SVGGElement;
    actions.register(edge, group);
    const openEdge = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      actions.edit(edge);
    };
    group.addEventListener('click', openEdge);
    group.addEventListener('dblclick', openEdge);
    group.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        openEdge(e);
        return;
      }
      if (e.key !== 'Delete' && e.key !== 'Backspace') return;
      e.preventDefault();
      e.stopPropagation();
      actions.remove(edge.id);
    });
    group.createSvg('path', {
      attr: {
        d: route.d,
        class: 'rp-protocol-editor-edge-hitbox',
      },
    });
    const edgePathEl = group.createSvg('path', {
      attr: {
        d: route.d,
        class: 'rp-protocol-editor-edge',
      },
    }) as SVGPathElement;
    // Loop exits carry `isLoopExit`; the modifier class lets CSS render them
    // apart from the loop body edges (green), matching the loop badge cue on
    // the source node.
    if (isLoopExit) edgePathEl.classList.add('is-loop-exit');
    const effectiveLabel = shouldDisplayProtocolEditorEdgeLabel(edge, from, to)
      ? deriveProtocolEditorEdgeLabel(to, edge.label)
      : undefined;
    if (effectiveLabel !== undefined && effectiveLabel.trim() !== '') {
      const labelGroup = group.createSvg('g', { attr: { class: 'rp-protocol-editor-edge-label-group' } });
      const labelText = displayProtocolEditorEdgeLabel(effectiveLabel);
      const labelX = route.labelX;
      const labelY = route.labelY;
      const approxWidth = Math.min(220, Math.max(48, labelText.length * 7 + 18));
      labelGroup.createSvg('rect', {
        attr: {
          x: String(labelX - approxWidth / 2),
          y: String(labelY - 15),
          width: String(approxWidth),
          height: '22',
          rx: '11',
          class: 'rp-protocol-editor-edge-label-bg',
        },
      });
      const label = labelGroup.createSvg('text', {
        attr: {
          x: String(labelX),
          y: String(labelY),
          class: 'rp-protocol-editor-edge-label',
          'text-anchor': 'middle',
        },
      });
      label.textContent = labelText.length > 28 ? `${labelText.slice(0, 27)}…` : labelText; // User-authored protocol text
    }
  });
}

/** Reposition existing paths and labels from live geometry without replacing focused elements. */
export function updateEditorEdgePaths(
  svg: SVGSVGElement, doc: ProtocolDocumentV1, direction: LayoutDirection, geometry: (node: ProtocolNodeRecord) => Rect,
  output?: EdgeActions['output'],
): void {
  const anchor = (node: ProtocolNodeRecord, side: PortSide) => {
    const point = side === outputPortSide(direction) ? output?.(node) : undefined;
    return point ?? portAnchor(geometry(node), side);
  };
  visitEdges(doc, direction, anchor, (edge, route) => {
    const group = svg.querySelector(`[data-edge-id="${CSS.escape(edge.id)}"]`) as SVGGElement | null;
    if (group === null) return;
    const hitboxEl = group.querySelector('.rp-protocol-editor-edge-hitbox') as SVGPathElement | null;
    if (hitboxEl !== null) hitboxEl.setAttr('d', route.d);
    const pathEl = group.querySelector('.rp-protocol-editor-edge') as SVGPathElement | null;
    if (pathEl !== null) pathEl.setAttr('d', route.d);
    const labelGroup = group.querySelector('.rp-protocol-editor-edge-label-group') as SVGGElement | null;
    if (labelGroup !== null) {
      const rectEl = labelGroup.querySelector('rect');
      const textEl = labelGroup.querySelector('text');
      if (rectEl !== null && textEl !== null) {
        const labelText = textEl.textContent ?? '';
        const approxWidth = Math.min(220, Math.max(48, labelText.length * 7 + 18));
        rectEl.setAttr('x', String(route.labelX - approxWidth / 2));
        rectEl.setAttr('y', String(route.labelY - 15));
        rectEl.setAttr('width', String(approxWidth));
        textEl.setAttr('x', String(route.labelX));
        textEl.setAttr('y', String(route.labelY));
      }
    }
  });
}
