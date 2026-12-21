import { protocolEditorEdgeRoute } from './edge-routing';
import type { LayoutDirection, Point } from './geometry';
import type { GestureScope } from './pointer-gesture';

interface ConnectionHost {
  canEdit(): boolean;
  start(): Point;
  direction(): LayoutDirection;
  canvasPoint(event: MouseEvent): Point;
  drop(event: MouseEvent, targetId: string | null): void;
}

const inputSelector = '.rp-protocol-editor-port-input';

function nearestInput(viewport: HTMLElement, event: MouseEvent): HTMLElement | null {
  let best: HTMLElement | null = null;
  let distance = Number.POSITIVE_INFINITY;
  for (const port of Array.from(viewport.querySelectorAll<HTMLElement>(inputSelector))) {
    const rect = port.getBoundingClientRect();
    const dx = event.clientX - rect.left - rect.width / 2;
    const dy = event.clientY - rect.top - rect.height / 2;
    const gap = Math.hypot(dx, dy);
    if (gap < distance) {
      distance = gap;
      best = port;
    }
  }
  return distance <= 32 ? best : null;
}

export function bindConnectionDrag(
  scope: GestureScope,
  host: ConnectionHost,
  outputPort: HTMLElement,
  viewport: HTMLElement,
  svg: SVGSVGElement,
): void {
  outputPort.addEventListener('mousedown', event => {
    if (!scope.isCurrent() || event.button !== 0 || !host.canEdit()) return;
    event.preventDefault();
    event.stopPropagation();
    const start = host.start();
    const direction = host.direction();
    const route = (point: Point) => protocolEditorEdgeRoute(start.x, start.y, point.x, point.y, direction).d;
    const preview = svg.createSvg('path', {
      attr: {
        d: route(direction === 'TB' ? { ...start, y: start.y + 80 } : { ...start, x: start.x + 80 }),
        class: 'rp-protocol-editor-edge rp-protocol-editor-edge-preview',
      },
    });
    const move = (pointer: MouseEvent) => preview.setAttr('d', route(host.canvasPoint(pointer)));
    const end = (pointer: MouseEvent) => {
      preview.remove();
      const target = document.elementFromPoint(pointer.clientX, pointer.clientY);
      // A drop in a different editor is neither a connection nor an empty-canvas drop.
      if (!target || !viewport.contains(target)) return;
      const port = target.closest<HTMLElement>(inputSelector) ?? nearestInput(viewport, pointer);
      host.drop(pointer, port?.getAttr('data-node-id') ?? null);
    };
    scope.track(move, end, () => preview.remove());
  });
}
