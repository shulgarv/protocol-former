import { bindTemplateModalActions, type TemplateModalHost } from './template-modal';

export function openSelfCheckModal(host: TemplateModalHost): void {
  const { t } = host;
  const backdrop = document.body.createDiv({ cls: 'rp-protocol-editor-modal-backdrop' });
  const modal = backdrop.createDiv({ cls: 'rp-protocol-editor-modal rp-protocol-editor-self-check-modal' });
  modal.createEl('h3', { text: t('selfCheck.title') });
  const body = modal.createDiv({ cls: 'rp-protocol-editor-modal-body' });
  const enabledRow = body.createEl('label', { cls: 'rp-protocol-editor-self-check-enabled' });
  const enabledCheckbox = enabledRow.createEl('input', { type: 'checkbox' });
  enabledCheckbox.checked = host.doc.selfCheckEnabled === true;
  enabledRow.createSpan({ text: t('selfCheck.enabled') });
  const rows = body.createDiv({ cls: 'rp-protocol-editor-self-check-list' });
  const values = [...(host.doc.selfCheckItems ?? []), ''];
  let enabled = enabledCheckbox.checked;

  const closeModal = host.own(() => backdrop.remove());
  const persist = () => host.save({
    selfCheckEnabled: enabled,
    selfCheckItems: values.map(value => value.trim()).filter(Boolean),
  });
  const createSelfCheckRow = (index: number) => {
    const row = rows.createDiv({ cls: 'rp-protocol-editor-self-check-row' });
    const input = row.createEl('input', {
      type: 'text',
      value: values[index] ?? '',
      attr: { placeholder: t('selfCheck.addItem') },
    });
    const removeBtn = row.createEl('button', {
      cls: 'rp-protocol-editor-modal-btn',
      text: '×',
      attr: { 'aria-label': t('selfCheck.removeItem') },
    });
    input.addEventListener('input', () => {
      values[index] = input.value;
      if (index === values.length - 1 && input.value.trim().length > 0) {
        values.push('');
        createSelfCheckRow(values.length - 1);
      }
      void persist();
    });
    removeBtn.addEventListener('click', () => {
      values[index] = '';
      row.remove();
      void persist();
    });
  };
  const renderRows = () => {
    rows.empty();
    rows.toggle(enabled);
    if (!enabled) return;
    if (values.length === 0 || values[values.length - 1]?.trim().length !== 0) values.push('');
    for (let index = 0; index < values.length; index += 1) createSelfCheckRow(index);
  };
  enabledCheckbox.addEventListener('change', () => {
    enabled = enabledCheckbox.checked;
    renderRows();
    void persist();
  });
  renderRows();

  const saveAndClose = () => {
    void persist().then(saved => { if (saved) closeModal(); });
  };
  bindTemplateModalActions(modal, backdrop, t, saveAndClose, closeModal);
}
