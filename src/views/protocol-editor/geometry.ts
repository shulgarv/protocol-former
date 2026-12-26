import type { ProtocolDocumentV1 } from '../../protocol/protocol-document';

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Rect extends Point, Size {}

export type LayoutDirection = NonNullable<ProtocolDocumentV1['layoutDirection']>;
export type PortSide = 'left' | 'right' | 'top' | 'bottom';

export const DEFAULT_NODE_WIDTH = 200;
export const DEFAULT_NODE_HEIGHT = 80;
export const MIN_NODE_WIDTH = 120;
export const MIN_NODE_HEIGHT = 50;

export const DEFAULT_VIEWPORT_WIDTH = 30000;
export const DEFAULT_VIEWPORT_HEIGHT = 24000;
export const PROTOCOL_EDITOR_ORIGIN_X = DEFAULT_VIEWPORT_WIDTH / 2;
export const PROTOCOL_EDITOR_ORIGIN_Y = DEFAULT_VIEWPORT_HEIGHT / 2;
export const ZOOM_STEP = 0.1;
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2;

export function clampProtocolEditorZoom(zoom: number): number {
  if (!Number.isFinite(zoom)) return 1;
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

export function screenDeltaToProtocolEditorDelta(delta: number, zoom: number): number {
  return delta / clampProtocolEditorZoom(zoom);
}

// Document coordinates are relative to the center of the unscaled surface.
export function worldToSurface({ x, y }: Point): Point {
  return { x: x + PROTOCOL_EDITOR_ORIGIN_X, y: y + PROTOCOL_EDITOR_ORIGIN_Y };
}

export function surfaceToWorld({ x, y }: Point): Point {
  return { x: x - PROTOCOL_EDITOR_ORIGIN_X, y: y - PROTOCOL_EDITOR_ORIGIN_Y };
}

export function normalizeNodeSize({ width, height }: Size): Size {
  return {
    width: Math.max(MIN_NODE_WIDTH, Math.round(width || DEFAULT_NODE_WIDTH)),
    height: Math.max(MIN_NODE_HEIGHT, Math.round(height || DEFAULT_NODE_HEIGHT)),
  };
}

export function documentNodeRect(node: Rect): Rect {
  return { x: node.x, y: node.y, ...normalizeNodeSize(node) };
}

export function inputPortSide(direction: LayoutDirection): PortSide {
  return direction === 'TB' ? 'top' : 'left';
}

export function outputPortSide(direction: LayoutDirection): PortSide {
  return direction === 'TB' ? 'bottom' : 'right';
}

export function portAnchor({ x, y, width, height }: Rect, side: PortSide): Point {
  switch (side) {
    case 'left': return { x, y: y + height / 2 };
    case 'right': return { x: x + width, y: y + height / 2 };
    case 'top': return { x: x + width / 2, y };
    case 'bottom': return { x: x + width / 2, y: y + height };
  }
}

/** Smallest world rect covering every visible node; null for an empty canvas. */
export function contentBoundsOf(rects: readonly Rect[]): Rect | null {
  if (rects.length === 0) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const { x, y, width, height } of rects) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x + width);
    maxY = Math.max(maxY, y + height);
  }
  if (![minX, minY, maxX, maxY].every(Number.isFinite)) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

/** Fit everything on screen without magnifying past 100%. */
export function fitZoomForBounds(bounds: Rect, viewport: Size, padding = 48): number {
  if (!(viewport.width > 0) || !(viewport.height > 0)) return 1;
  const usableWidth = Math.max(1, viewport.width - padding * 2);
  const usableHeight = Math.max(1, viewport.height - padding * 2);
  const scale = Math.min(usableWidth / Math.max(1, bounds.width), usableHeight / Math.max(1, bounds.height));
  return clampProtocolEditorZoom(Math.min(1, scale));
}

/** Scroll offsets that center a world rect inside the viewport at the given zoom. */
export function centeredScrollFor(bounds: Rect, zoom: number, viewport: Size): Point {
  const center = worldToSurface({ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 });
  return {
    x: Math.max(0, center.x * zoom - viewport.width / 2),
    y: Math.max(0, center.y * zoom - viewport.height / 2),
  };
}
