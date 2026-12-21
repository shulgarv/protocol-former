import { conclusionPresetFields, readConclusionBlocks } from '../../protocol/conclusion-blocks';
import { createBlockHeading } from '../conclusion-block-heading';
import { bindTemplateModalActions, type TemplateModalHost } from './template-modal';

/** Unique label target for the conclusion-draft preset textarea. */
let nextConclusionDraftFieldId = 0;

/** Edit the protocol template only, never a running session's report. */
export function openConclusionDraftModal(host: TemplateModalHost): void {
  const { t } = host;
  const backdrop = document.body.createDiv({ cls: 'rp-protocol-editor-modal-backdrop' });
  const modal = backdrop.createDiv({ cls: 'rp-protocol-editor-modal rp-protocol-editor-conclusion-draft-modal' });
  modal.createEl('h3', { text: t('protocolEditor.conclusionDraftTitle') });
  const body = modal.createDiv({ cls: 'rp-protocol-editor-modal-body' });
  body.createDiv({
    cls: 'rp-protocol-editor-modal-help',
    text: t('protocolEditor.conclusionDraftHelp'),
  });
  const fields = body.createDiv({ cls: 'rp-draft-sections' });
  const blocks = readConclusionBlocks(host.doc).map(b => ({ title: b.title, text: b.items.join('\n') }));
  let saveTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  const persist = () => host.save(conclusionPresetFields(blocks.map(b => ({
    title: b.title.trim(), items: b.text.split(/\r?\n/).map(line => line.trim()).filter(Boolean),
  }))));
  const cancelTimer = () => {
    if (saveTimer !== null) globalThis.clearTimeout(saveTimer);
    saveTimer = null;
  };
  let revision = 0;
  const changed = () => {
    revision++;
    cancelTimer();
    saveTimer = globalThis.setTimeout(() => {
      saveTimer = null;
      void persist();
    }, 400);
  };
  const renderBlocks = (focus?: number) => {
    fields.empty();
    blocks.forEach((block, index) => {
      const field = fields.createDiv({ cls: 'rp-protocol-editor-modal-field' });
      const heading = createBlockHeading(field, t, block.title, index, blocks.length,
        () => { block.title = heading.input.value; changed(); }, target => {
          blocks.splice(index, 1);
          if (target !== null) blocks.splice(target, 0, block);
          renderBlocks(target ?? 0);
          changed();
        });
      const id = `rp-conclusion-draft-items-${++nextConclusionDraftFieldId}`;
      field.createEl('label', { text: t('protocolEditor.conclusionDraftLabel'), attr: { for: id } });
      const textarea = field.createEl('textarea', {
        attr: { id, rows: '3', placeholder: t('protocolEditor.conclusionDraftPlaceholder') },
      });
      textarea.value = block.text;
      if (heading.remove) heading.remove.disabled = Boolean(block.text.trim());
      textarea.addEventListener('input', () => {
        block.text = textarea.value;
        if (heading.remove) heading.remove.disabled = Boolean(block.text.trim());
        changed();
      });
      if (focus === index) heading.input.focus();
    });
  };
  renderBlocks();
  body.createEl('button', { text: t('runnerDraft.addBlock'), cls: 'rp-draft-add-block' }).addEventListener('click', () => {
    blocks.push({ title: '', text: '' });
    renderBlocks(blocks.length - 1);
    changed();
  });

  const closeModal = host.own(() => {
    cancelTimer();
    backdrop.remove();
  });
  const saveAndClose = () => {
    cancelTimer();
    // A previous write must not close the form and cancel a newer pending edit.
    const savingRevision = revision;
    void persist().then(saved => {
      if (saved && savingRevision === revision) closeModal();
    });
  };
  bindTemplateModalActions(modal, backdrop, t, saveAndClose, saveAndClose);
}
