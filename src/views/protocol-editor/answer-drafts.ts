import type { Translator } from '../../i18n';
import type { AnswerDraft } from './node-edit';

/** These rows belong to the question dialog, not the document, until Save. */
export function mountAnswerDrafts(body: HTMLElement, t: Translator, id: string, canEdit: () => boolean) {
  const rows: { label: HTMLInputElement; text: HTMLTextAreaElement }[] = [];
  const list = body.createDiv({ cls: 'rp-answer-drafts' });
  const add = body.createEl('button', {
    cls: 'rp-answer-add', text: t('protocolEditor.addAnswer'), attr: { type: 'button' },
  });
  let sequence = 0;
  const append = () => {
    if (!canEdit()) return;
    const prefix = `${id}-answer-${++sequence}`;
    const row = list.createDiv({ cls: 'rp-answer-draft rp-protocol-editor-modal-field' });
    const buttonField = row.createDiv();
    buttonField.createEl('label', { text: t('protocolEditor.buttonLabel'), attr: { for: `${prefix}-label` } });
    const label = buttonField.createEl('input', { attr: { type: 'text', id: `${prefix}-label` } });
    const textField = row.createDiv();
    textField.createEl('label', { text: t('protocolEditor.insertText'), attr: { for: `${prefix}-text` } });
    const text = textField.createEl('textarea', { attr: { id: `${prefix}-text`, rows: '2' } });
    const remove = row.createEl('button', {
      cls: 'clickable-icon', text: '×', attr: { type: 'button', 'aria-label': t('protocolEditor.removeDraftAnswer') },
    });
    const draft = { label, text };
    rows.push(draft);
    remove.addEventListener('click', () => {
      if (!canEdit()) return;
      const index = rows.indexOf(draft);
      if (index < 0) return;
      rows.splice(index, 1);
      row.remove();
      (rows[index]?.label ?? add).focus();
    });
    label.focus();
  };
  add.addEventListener('click', append);

  return {
    append,
    read: (): AnswerDraft[] => rows.map(row => ({ label: row.label.value, answerText: row.text.value })),
    validate(): boolean {
      const empty = rows.find(row => !row.label.value.trim() && !row.text.value.trim());
      if (!empty) return true;
      empty.label.focus();
      return false;
    },
  };
}
