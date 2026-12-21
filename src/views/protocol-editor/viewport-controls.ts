import { clampProtocolEditorZoom, ZOOM_STEP } from './geometry';
import type { GestureScope } from './pointer-gesture';

interface ViewportHost {
  zoom(): number;
  setZoom(zoom: number): void;
  createAt(event: MouseEvent): void;
  updateMinimap(): void;
  scheduleSave(): void;
  finishPan(): void;
}

function isBackground(event: MouseEvent): boolean {
  const target = event.target as Element;
  return !target.closest('.rp-protocol-editor-minimap, .rp-protocol-editor-node, .rp-protocol-editor-port, .rp-protocol-editor-edge-group');
}

export function bindViewportControls(scope: GestureScope, viewport: HTMLElement, host: ViewportHost): void {
  viewport.addEventListener('dblclick', event => {
    if (!scope.isCurrent() || event.button !== 0 || !isBackground(event)) return;
    event.preventDefault();
    event.stopPropagation();
    host.createAt(event);
  });

  viewport.addEventListener('mousedown', event => {
    if (!scope.isCurrent() || event.button !== 0 || event.detail > 1 || !isBackground(event)) return;
    event.preventDefault();
    viewport.addClass('is-panning');
    const { scrollLeft, scrollTop } = viewport;
    const move = (pointer: MouseEvent) => {
      viewport.scrollLeft = scrollLeft - (pointer.clientX - event.clientX);
      viewport.scrollTop = scrollTop - (pointer.clientY - event.clientY);
      host.updateMinimap();
    };
    const cleanup = () => viewport.removeClass('is-panning');
    scope.track(move, () => {
      cleanup();
      host.finishPan();
    }, cleanup);
  });

  const changed = () => {
    host.updateMinimap();
    host.scheduleSave();
  };
  viewport.addEventListener('wheel', event => {
    if (!scope.isCurrent() || (!event.ctrlKey && !event.metaKey)) return;
    event.preventDefault();
    const zoom = host.zoom();
    const next = clampProtocolEditorZoom(zoom + (event.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP));
    if (next === zoom) return;

    // Keep the same canvas point under the pointer when the surface scales.
    const rect = viewport.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    const anchorX = (viewport.scrollLeft + x) / zoom;
    const anchorY = (viewport.scrollTop + y) / zoom;
    host.setZoom(next);
    viewport.scrollLeft = anchorX * next - x;
    viewport.scrollTop = anchorY * next - y;
    changed();
  }, { passive: false });

  viewport.addEventListener('scroll', () => {
    if (scope.isCurrent()) changed();
  });
}
