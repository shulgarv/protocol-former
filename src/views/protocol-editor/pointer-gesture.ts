import type { ProtocolEditorDocumentOwner } from '../protocol-editor-document-owner';

type Handler = (event: MouseEvent) => void;

export interface GestureScope {
  isCurrent(): boolean;
  track(move: Handler, end: Handler, cancel: () => void): void;
}

/** Bind to the document that rendered the control, not the one active on mouseup. */
export function captureGestures(owner: ProtocolEditorDocumentOwner): GestureScope | null {
  const lease = owner.capture();
  if (lease === null) return null;
  const isCurrent = () => owner.isCurrent(lease);
  return {
    isCurrent,
    track(move, end, cancel) {
      let finished = false;
      const onMove = (event: MouseEvent) => {
        if (!finished && isCurrent()) move(event);
      };
      const onUp = (event: MouseEvent) => {
        if (finished) return;
        finished = isCurrent();
        dispose();
        if (finished) end(event);
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
      const dispose = owner.own(lease, () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        if (!finished) cancel();
      });
    },
  };
}
