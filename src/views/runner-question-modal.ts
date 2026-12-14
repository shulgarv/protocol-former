import { Modal, type App } from 'obsidian';
import type { ProtocolGraph, QuestionNode } from '../graph/graph-model';
import { nodeLabel } from '../graph/node-label';
import type { Translator } from '../i18n';
import type { SnippetService } from '../snippets/snippet-service';
import { questionContinuations, removableNodes, type QuestionEdit } from './protocol-editor/question-edit';
import { SnippetTreePicker, type SnippetTreePickerResult } from './snippet-tree-picker';

interface QuestionModalOptions {
  graph: ProtocolGraph;
  question: QuestionNode;
  t: Translator;
  snippetService: SnippetService;
  snippetFolderPath: string;
  save(edit: QuestionEdit): Promise<string | null>;
  onDismiss(saved: boolean): void;
}

/** Edits authored fields only. Never seed this form with session answers or draft text. */
export class RunnerQuestionModal extends Modal {
  private picker: SnippetTreePicker | null = null;
  private saving = false;
  private saved = false;
  private closed = false;

  constructor(app: App, private readonly options: QuestionModalOptions) {
    super(app);
  }

  onOpen(): void {
    const { graph, question, t, snippetService, snippetFolderPath } = this.options;
    this.titleEl.setText(t('runnerEdit.title'));
    const form = this.contentEl.createEl('fieldset', { cls: 'rp-question-edit' });
    form.createDiv({ cls: 'setting-item-description', text: t('runnerEdit.hint') });
    const field = (parent: HTMLElement, text: string) => {
      const wrapper = parent.createEl('label', { cls: 'rp-question-edit-field' });
      wrapper.createSpan({ text });
      return wrapper;
    };
    const prompt = field(form, t('protocolEditor.questionTextLabel')).createEl('textarea', { attr: { rows: '3' } });
    prompt.value = question.questionText;
    const initialPrompt = prompt.value;
    const action = field(form, t('runnerEdit.action')).createEl('select');
    action.createEl('option', { text: t('runnerEdit.textOnly'), attr: { value: '' } });
    action.createEl('option', { text: t('runnerEdit.answer'), attr: { value: 'answer' } });
    action.createEl('option', { text: t('runnerEdit.snippet'), attr: { value: 'snippet' } });

    const answerFields = form.createDiv();
    const answerLabel = field(answerFields, t('protocolEditor.answerButtonLabelLabel')).createEl('input', { type: 'text' });
    const answerText = field(answerFields, t('protocolEditor.answerTextLabel')).createEl('textarea', { attr: { rows: '3' } });
    const toggle = answerFields.createEl('label');
    const freeText = toggle.createEl('input', { type: 'checkbox' });
    toggle.createSpan({ text: t('protocolEditor.freeTextAnswerLabel') });
    freeText.addEventListener('change', () => { answerText.disabled = freeText.checked; });

    const snippetFields = form.createDiv();
    const snippetLabel = field(snippetFields, t('protocolEditor.snippetNodeLabelLabel')).createEl('input', { type: 'text' });
    const summary = snippetFields.createDiv({ cls: 'rp-question-edit-target', text: t('protocolEditor.snippetTargetHelp') });
    const container = snippetFields.createDiv({ cls: 'rp-stp-inline-host' });
    let target: SnippetTreePickerResult | undefined;

    const nextField = field(form, t('runnerEdit.next'));
    const next = nextField.createEl('select');
    const routes = questionContinuations(graph, question);
    const needsChoice = routes.length > 1;
    if (needsChoice) next.createEl('option', { text: t('runnerEdit.choose'), attr: { value: '' } });
    if (!routes.includes(null)) routes.push(null);
    routes.forEach((id, index) => {
      const node = id === null ? undefined : graph.nodes.get(id);
      const caption = node ? nodeLabel(node) : t(question.loop ? 'runnerEdit.repeat' : 'runnerEdit.end');
      next.createEl('option', { text: caption, attr: { value: String(index) } });
    });
    next.value = needsChoice ? '' : '0';

    const candidates = removableNodes(graph, question);
    if (candidates.length) action.createEl('option', { text: t('runnerEdit.remove'), attr: { value: 'remove' } });
    const removal = form.createDiv();
    const selected = field(removal, t('runnerEdit.node')).createEl('select', { cls: 'rp-remove-node' });
    selected.createEl('option', { text: t('runnerEdit.selectNode'), attr: { value: '' } });
    for (const node of candidates) {
      selected.createEl('option', { text: `${nodeLabel(node)} (${node.id})`, attr: { value: node.id } });
    }
    const warning = removal.createEl('label');
    const confirm = warning.createEl('input', { type: 'checkbox', cls: 'rp-confirm-remove' });
    warning.createSpan({ text: t('runnerEdit.confirmRemove') });
    selected.addEventListener('change', () => { confirm.checked = false; });

    const error = form.createDiv({ cls: 'rp-question-edit-error', attr: { role: 'alert' } });
    const buttons = form.createDiv({ cls: 'modal-button-container' });
    const cancel = buttons.createEl('button', { text: t('protocolEditor.cancel') });
    const save = buttons.createEl('button', { text: t('protocolEditor.save'), cls: 'mod-cta' });
    const update = () => {
      error.setText('');
      const answer = action.value === 'answer';
      const snippet = action.value === 'snippet';
      answerFields.hidden = !answer;
      snippetFields.hidden = !snippet;
      nextField.hidden = !answer && !snippet;
      removal.hidden = action.value !== 'remove';
      confirm.checked = false;
      if (!snippet || this.picker !== null || this.closed) return;
      this.picker = new SnippetTreePicker({
        app: this.app, snippetService, container, t, rootPath: snippetFolderPath, mode: 'both',
        onSelect: result => {
          if (this.closed || this.saving) return;
          target = result;
          error.setText('');
          summary.setText(result.relativePath);
        },
      });
      void this.picker.mount().catch(() => {
        if (!this.closed) error.setText(t('runnerEdit.pickSnippet'));
      });
    };
    action.addEventListener('change', update);
    update();
    cancel.addEventListener('click', () => this.close());
    save.addEventListener('click', async () => {
      if (this.closed || this.saving) return;
      const changed = prompt.value !== initialPrompt;
      const edit: QuestionEdit = { questionText: changed ? prompt.value : question.questionText };
      if (action.value === 'remove') {
        if (!selected.value || !confirm.checked) return error.setText(t('runnerEdit.selectNode'));
        edit.removeId = selected.value;
      } else if (action.value !== '') {
        const nextId = next.value === '' ? undefined : routes[Number(next.value)];
        if (nextId === undefined) return error.setText(t('runnerEdit.choose'));
        if (action.value === 'answer') {
          const label = answerLabel.value.trim();
          const text = freeText.checked ? '' : answerText.value;
          if (!label && !text.trim()) return error.setText(t('runnerEdit.emptyAnswer'));
          edit.option = { kind: 'answer', label, answerText: text, freeText: freeText.checked, nextId };
        } else {
          if (!target) return error.setText(t('runnerEdit.pickSnippet'));
          edit.option = { kind: 'snippet', label: snippetLabel.value, target: target.kind, relativePath: target.relativePath, nextId };
        }
      } else if (!changed) {
        this.close();
        return;
      }
      this.saving = true;
      form.disabled = true;
      error.setText('');
      const failure = await this.options.save(edit).catch(() => t('runnerEdit.failed'));
      if (this.closed) return;
      this.saving = false;
      form.disabled = false;
      if (failure !== null) return error.setText(failure);
      this.saved = true;
      this.close();
    });
    prompt.focus();
  }

  /** A submitted write cannot be cancelled by Escape. Host teardown still wins. */
  close(): void {
    if (!this.saving && !this.closed) super.close();
  }

  dispose(): void {
    if (!this.closed) super.close();
  }

  onClose(): void {
    this.closed = true;
    this.picker?.unmount();
    this.picker = null;
    this.contentEl.empty();
    this.options.onDismiss(this.saved);
  }
}
