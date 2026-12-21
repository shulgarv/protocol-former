import { Notice } from 'obsidian';
import type { Translator } from '../../i18n';
import type { ProtocolEdgeRecord, ProtocolNodeRecord } from '../../protocol/protocol-document';
import { canCreateProtocolEditorEdge, displayProtocolEditorEdgeLabel, normalizeProtocolEditorEdgeLabel } from './edge-rules';
import { createModalBackdropCloseGuard } from './modal-backdrop';

interface EdgeEditHost {
  t: Translator;
  nodes: ProtocolNodeRecord[];
  nodeTitle(node: ProtocolNodeRecord): string;
  edges(): ProtocolEdgeRecord[];
  isCurrent(): boolean;
  own(dispose: () => void): () => void;
  save(edge: ProtocolEdgeRecord): Promise<boolean>;
  reload(): void;
  deleteEdge(): Promise<void>;
}

export function openEdgeEditModal(host: EdgeEditHost, edge: ProtocolEdgeRecord): void {
  const { t, nodes } = host;
  const modalEl = document.body.createDiv({ cls: 'rp-protocol-editor-modal-backdrop' });
  const modal = modalEl.createDiv({ cls: 'rp-protocol-editor-modal' });
  const header = modal.createDiv({ cls: 'rp-protocol-editor-modal-header' });
  header.createEl('h3', { text: t('protocolEditor.editEdge') });
  const closeBtn = header.createEl('button', { cls: 'rp-protocol-editor-modal-close', text: '✕', attr: { 'aria-label': t('protocolEditor.close') } });
  const closeModal = host.own(() => {
    modalEl.remove();
  });
  closeBtn.addEventListener('click', closeModal);

  const body = modal.createDiv({ cls: 'rp-protocol-editor-modal-body' });
  const nodeLabelForSelect = (node: ProtocolNodeRecord) => `${host.nodeTitle(node)} (${node.kind ?? t('protocolEditor.untyped')})`;
  const addNodeSelect = (label: string, initial: string) => {
    const field = body.createDiv({ cls: 'rp-protocol-editor-modal-field' });
    field.createEl('label', { text: label });
    const select = field.createEl('select') as HTMLSelectElement;
    for (const node of nodes) {
      select.createEl('option', { attr: { value: node.id }, text: nodeLabelForSelect(node) });
    }
    select.value = initial;
    return select;
  };
  const fromSelect = addNodeSelect(t('protocolEditor.edgeFromLabel'), edge.fromNodeId);
  const toSelect = addNodeSelect(t('protocolEditor.edgeToLabel'), edge.toNodeId);
  const labelField = body.createDiv({ cls: 'rp-protocol-editor-modal-field' });
  labelField.createEl('label', { text: t('protocolEditor.edgeLabelLabel') });
  const labelInput = labelField.createEl('input', {
    attr: {
      type: 'text',
      value: displayProtocolEditorEdgeLabel(edge.label),
      placeholder: t('protocolEditor.edgeLabelPlaceholder'),
    },
  }) as HTMLInputElement;
  labelField.createDiv({ cls: 'rp-protocol-editor-modal-help', text: t('protocolEditor.edgeLabelHelp') });
  const exitField = body.createDiv({ cls: 'rp-protocol-editor-modal-field rp-protocol-editor-checkbox-field' });
  const exitLabel = exitField.createEl('label');
  const exitCheckbox = exitLabel.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
  exitLabel.appendText(` ${t('protocolEditor.loopExitLabel')}`);
  exitCheckbox.checked = edge.isLoopExit === true;
  const syncExitVisibility = () => {
    const fromNode = nodes.find((node) => node.id === fromSelect.value);
    const isLoopSource = fromNode?.kind === 'question' && fromNode.fields['loop'] === true;
    exitField.style.display = isLoopSource ? '' : 'none';
    if (!isLoopSource) exitCheckbox.checked = false;
  };
  fromSelect.addEventListener('change', syncExitVisibility);
  syncExitVisibility();

  const footer = modal.createDiv({ cls: 'rp-protocol-editor-modal-footer' });
  const deleteBtn = footer.createEl('button', {
    cls: 'rp-protocol-editor-modal-btn rp-protocol-editor-modal-btn-danger',
    text: t('protocolEditor.deleteEdgeLabel'),
  });
  const actionBtns = footer.createDiv({ cls: 'modal-actions' });
  const cancelBtn = actionBtns.createEl('button', { cls: 'rp-protocol-editor-modal-btn', text: t('protocolEditor.cancel') });
  const saveBtn = actionBtns.createEl('button', { cls: 'rp-protocol-editor-modal-btn rp-protocol-editor-modal-btn-primary', text: t('protocolEditor.save') });
  cancelBtn.addEventListener('click', closeModal);

  saveBtn.addEventListener('click', async () => {
    if (!host.isCurrent()) return;
    const nextFrom = fromSelect.value;
    const nextTo = toSelect.value;
    const decision = canCreateProtocolEditorEdge(host.edges().filter(candidate => candidate.id !== edge.id), nextFrom, nextTo);
    if (decision === 'self') { new Notice(t('protocolEditor.selfEdgeRejected')); return; }
    if (decision === 'duplicate') { new Notice(t('protocolEditor.duplicateEdgeRejected')); return; }
    try {
      const saved = await host.save({
        ...edge,
        fromNodeId: nextFrom,
        toNodeId: nextTo,
        label: normalizeProtocolEditorEdgeLabel(labelInput.value),
        isLoopExit: exitCheckbox.checked ? true : undefined,
      });
      if (!saved || !host.isCurrent()) return;
      closeModal();
      new Notice(t('protocolEditor.edgeSaved'));
      host.reload();
    } catch (err) {
      if (host.isCurrent()) new Notice(t('protocolEditor.saveFailed', { error: String(err) }));
    }
  });

  deleteBtn.addEventListener('click', async () => {
    closeModal();
    if (host.isCurrent()) await host.deleteEdge();
  });

  const backdropGuard = createModalBackdropCloseGuard(modalEl);
  modalEl.addEventListener('pointerdown', backdropGuard.onPointerDown);
  modalEl.addEventListener('click', (e) => {
    if (backdropGuard.shouldCloseOnClick(e)) closeModal();
  });
}
