import type { ProtocolNodeRecord } from '../../protocol/protocol-document';
import { MIN_NODE_HEIGHT, MIN_NODE_WIDTH, screenDeltaToProtocolEditorDelta } from './geometry';
import type { GestureScope } from './pointer-gesture';

interface NodeGestureHost {
  canEdit(): boolean;
  zoom(): number;
  paint(node: ProtocolNodeRecord, rebuildEdges: boolean): void;
  restoreFocus(): void;
  save(): void;
}

export function bindNodeGestures(
  scope: GestureScope,
  host: NodeGestureHost,
  node: ProtocolNodeRecord,
  nodeEl: HTMLElement,
  resizeHandle: HTMLElement,
): void {
  const start = (event: MouseEvent, mode: 'move' | 'resize') => {
    if (!scope.isCurrent() || event.button !== 0 || !host.canEdit()) return;
    if (mode === 'move' && (event.target as Element).closest('.rp-protocol-editor-port')) return;
    event.preventDefault();
    event.stopPropagation();

    const resize = mode === 'resize';
    const nodeClass = resize ? 'rp-node-resizing' : 'rp-node-dragging';
    const bodyClass = resize ? 'rp-protocol-editor-resize-active' : 'rp-protocol-editor-drag-active';
    nodeEl.addClass(nodeClass);
    document.body.addClass(bodyClass);

    const { x, y, width, height } = node;
    const geometry = (pointer: MouseEvent, round: (value: number) => number) => {
      const zoom = host.zoom();
      const dx = screenDeltaToProtocolEditorDelta(pointer.clientX - event.clientX, zoom);
      const dy = screenDeltaToProtocolEditorDelta(pointer.clientY - event.clientY, zoom);
      return resize ? {
        width: Math.max(MIN_NODE_WIDTH, round(width + dx)),
        height: Math.max(MIN_NODE_HEIGHT, round(height + dy)),
      } : { x: round(x + dx), y: round(y + dy) };
    };

    let frame: number | null = null;
    let latest = event;
    let painted = false;
    const move = (pointer: MouseEvent) => {
      latest = pointer;
      if (frame !== null) return;
      frame = window.requestAnimationFrame(() => {
        frame = null;
        painted = true;
        // Preview only: the document must not retain an intermediate position.
        host.paint({ ...node, ...geometry(latest, value => value) }, false);
      });
    };
    const cleanup = () => {
      if (frame !== null) window.cancelAnimationFrame(frame);
      nodeEl.removeClass(nodeClass);
      document.body.removeClass(bodyClass);
    };
    const end = (pointer: MouseEvent) => {
      cleanup();
      host.restoreFocus();
      const next = geometry(pointer, Math.round);
      const changed = resize ? next.width !== width || next.height !== height : next.x !== x || next.y !== y;
      if (changed) Object.assign(node, next);
      if (changed || painted) host.paint(node, resize && changed);
      if (changed) host.save();
    };
    scope.track(move, end, cleanup);
  };
  nodeEl.addEventListener('mousedown', event => start(event, 'move'));
  resizeHandle.addEventListener('mousedown', event => start(event, 'resize'));
}
