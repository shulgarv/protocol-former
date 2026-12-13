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
