import type { Translator } from '../../i18n';
import type { ProtocolDocumentV1 } from '../../protocol/protocol-document';
import { createModalBackdropCloseGuard } from './modal-backdrop';

type TemplateFields = Pick<ProtocolDocumentV1,
  'selfCheckEnabled' | 'selfCheckItems' | 'conclusionDraftItems' | 'conclusionDraftBlocks'>;

export interface TemplateModalHost {
  t: Translator;
  doc: TemplateFields;
  own(dispose: () => void): () => void;
  save(fields: TemplateFields): Promise<boolean>;
}

/** Self-check writes on input; a debounced preset also needs to flush on backdrop clicks. */
export function bindTemplateModalActions(
  modal: HTMLElement,
  backdrop: HTMLElement,
  t: Translator,
  saveAndClose: () => void,
  onBackdrop: () => void,
): void {
  const footer = modal.createDiv({ cls: 'rp-protocol-editor-modal-footer' });
  const doneBtn = footer.createEl('button', {
    cls: 'rp-protocol-editor-modal-btn rp-protocol-editor-modal-btn-primary',
    text: t('protocolEditor.save'),
  });
  doneBtn.addEventListener('click', saveAndClose);
  const guard = createModalBackdropCloseGuard(backdrop);
  backdrop.addEventListener('pointerdown', guard.onPointerDown);
  backdrop.addEventListener('click', event => {
    if (guard.shouldCloseOnClick(event)) onBackdrop();
  });
}
