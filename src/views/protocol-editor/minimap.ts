import type { ProtocolDocumentV1, ProtocolNodeRecord } from '../../protocol/protocol-document';
import { DEFAULT_VIEWPORT_HEIGHT, DEFAULT_VIEWPORT_WIDTH, surfaceToWorld, type Point, type Rect, type Size } from './geometry';

type Viewport = Pick<HTMLElement, 'scrollLeft' | 'scrollTop' | 'clientWidth' | 'clientHeight'>;
interface MinimapEdge {
  from: ProtocolNodeRecord;
  to: ProtocolNodeRecord;
  isLoopExit: boolean;
}

function contentBounds(nodes: readonly ProtocolNodeRecord[], edges: readonly MinimapEdge[]): Rect {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  function include(x: number, y: number): void {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  for (const { x, y, width, height } of nodes) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x + width > maxX) maxX = x + width;
    if (y + height > maxY) maxY = y + height;
  }
  for (const { from, to } of edges) {
    include(from.x + from.width, from.y + from.height / 2);
    include(to.x, to.y + to.height / 2);
  }
  if (![minX, minY, maxX, maxY].every(Number.isFinite)) {
    minX = minY = -100;
    maxX = maxY = 100;
  }
  const padding = 80;
  return {
    x: minX - padding,
    y: minY - padding,
    width: Math.max(maxX - minX + padding * 2, 300),
    height: Math.max(maxY - minY + padding * 2, 220),
  };
}

function fittedSize(bounds: Size, viewport: Viewport | null): Size {
  const minWidth = 180, minHeight = 130;
  let maxWidth = 640, maxHeight = 720;
  const vpWidth = viewport?.clientWidth ?? 0;
  const vpHeight = viewport?.clientHeight ?? 0;
  if (Number.isFinite(vpWidth) && vpWidth > 0 && Number.isFinite(vpHeight) && vpHeight > 0) {
    maxWidth = Math.max(minWidth, Math.round(vpWidth * 0.9));
    maxHeight = Math.max(minHeight, Math.round(vpHeight * 0.92));
  }

  // Keep the content's aspect ratio even when raising a dimension to its minimum.
  const scale = Math.min(maxWidth / bounds.width, maxHeight / bounds.height);
  let width = bounds.width * scale;
  let height = bounds.height * scale;
  if (width < minWidth) {
    height *= minWidth / width;
    width = minWidth;
  }
  if (height < minHeight) {
    width *= minHeight / height;
    height = minHeight;
  }
  return { width, height };
}

/** Owns minimap presentation only. The view guards gestures and saves viewport changes. */
export class ProtocolEditorMinimap {
  readonly element: HTMLElement;
  private readonly svg: SVGSVGElement;
  private readonly zoomIndicator: HTMLElement;
  private bounds: Rect | null = null;
  private viewportRect: SVGRectElement | null = null;

  constructor(parent: HTMLElement, zoom: number) {
    this.element = parent.createDiv({ cls: 'rp-protocol-editor-minimap' });
    this.element.setAttr('role', 'button');
    this.element.setAttr('tabindex', '0');
    // Obsidian shows aria-label as a hover tooltip over the whole minimap.
    this.svg = this.element.createSvg('svg', {
      attr: {
        class: 'rp-protocol-editor-minimap-svg',
        viewBox: `0 0 ${DEFAULT_VIEWPORT_WIDTH} ${DEFAULT_VIEWPORT_HEIGHT}`,
        preserveAspectRatio: 'none',
      },
    }) as SVGSVGElement;
    this.zoomIndicator = this.element.createDiv({ cls: 'rp-protocol-editor-zoom-indicator' });
    this.setZoom(zoom);
  }

  toggle(): void {
    this.element.toggleClass('is-hidden', !this.element.hasClass('is-hidden'));
  }

  setZoom(zoom: number): void {
    this.zoomIndicator.setText(`${Math.round(zoom * 100)}%`);
  }

  render({ nodes, edges }: Pick<ProtocolDocumentV1, 'nodes' | 'edges'>, viewport: Viewport | null, zoom: number): void {
    this.svg.empty();
    const nodeById = new Map(nodes.map(node => [node.id, node]));
    const connectedEdges: MinimapEdge[] = [];
    for (const edge of edges) {
      const from = nodeById.get(edge.fromNodeId);
      const to = nodeById.get(edge.toNodeId);
      if (from !== undefined && to !== undefined) connectedEdges.push({ from, to, isLoopExit: edge.isLoopExit === true });
    }

    const bounds = this.bounds = contentBounds(nodes, connectedEdges);
    const { x, y, width, height } = bounds;
    this.svg.setAttr('viewBox', `${x} ${y} ${width} ${height}`);
    const size = fittedSize(bounds, viewport);
    this.element.setCssProps({
      '--rp-minimap-width': `${Math.round(size.width)}px`,
      '--rp-minimap-height': `${Math.round(size.height)}px`,
    });

    this.svg.createSvg('rect', {
      attr: { x: String(x), y: String(y), width: String(width), height: String(height), class: 'rp-protocol-editor-minimap-bg' },
    });
    for (const { from, to, isLoopExit } of connectedEdges) {
      const line = this.svg.createSvg('line', {
        attr: {
          x1: String(from.x + from.width / 2),
          y1: String(from.y + from.height / 2),
          x2: String(to.x + to.width / 2),
          y2: String(to.y + to.height / 2),
          class: 'rp-protocol-editor-minimap-edge',
        },
      });
      if (isLoopExit) line.classList.add('is-loop-exit');
    }
    // No SVG titles: they duplicate the editor labels and obscure the minimap while panning.
    for (const node of nodes) {
      this.svg.createSvg('rect', {
        attr: {
          x: String(node.x),
          y: String(node.y),
          width: String(node.width),
          height: String(node.height),
          rx: '4',
          class: `rp-protocol-editor-minimap-node rp-protocol-editor-minimap-node-${node.kind ?? 'untyped'}`,
        },
      });
    }
    this.viewportRect = this.svg.createSvg('rect', {
      attr: { class: 'rp-protocol-editor-minimap-viewport', x: '0', y: '0', width: '0', height: '0' },
    }) as SVGRectElement;
    this.updateViewport(viewport, zoom);
  }

  updateViewport(viewport: Viewport | null, zoom: number): void {
    if (viewport === null || this.viewportRect === null) return;
    const { x, y } = surfaceToWorld({ x: viewport.scrollLeft / zoom, y: viewport.scrollTop / zoom });
    this.viewportRect.setAttr('x', String(x));
    this.viewportRect.setAttr('y', String(y));
    this.viewportRect.setAttr('width', String(viewport.clientWidth / zoom));
    this.viewportRect.setAttr('height', String(viewport.clientHeight / zoom));
  }

  worldPointAt(clientX: number, clientY: number): Point | null {
    if (this.bounds === null) return null;
    const rect = this.svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: this.bounds.x + ((clientX - rect.left) / rect.width) * this.bounds.width,
      y: this.bounds.y + ((clientY - rect.top) / rect.height) * this.bounds.height,
    };
  }
}
