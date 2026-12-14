import { Modal, setIcon, type App } from 'obsidian';
import { orderedOutgoingEdges } from '../graph/edge-order';
import type { ProtocolGraph, QuestionNode } from '../graph/graph-model';
import { nodeLabel } from '../graph/node-label';
import type { Translator } from '../i18n';
import type { SnippetService } from '../snippets/snippet-service';
import { optionCaption, questionContinuations, removableNodes, type NewOption, type QuestionEdit } from './protocol-editor/question-edit';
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

function field(parent: HTMLElement, text: string): HTMLLabelElement {
  const wrapper = parent.createEl('label', { cls: 'rp-question-edit-field' });
  wrapper.createSpan({ text });
  return wrapper;
}

/** Edits authored fields only. Never seed this form with session answers or draft text. */
export class RunnerQuestionModal extends Modal {
  private child: AddOptionModal | null = null;
  private saving = false;
  private saved = false;
  private closed = false;

  constructor(app: App, private readonly options: QuestionModalOptions) {
    super(app);
  }

  onOpen(): void {
    const { graph, question, t } = this.options;
    this.titleEl.setText(t('runnerEdit.title'));
    const form = this.contentEl.createEl('fieldset', { cls: 'rp-question-edit' });
    form.createDiv({ cls: 'setting-item-description', text: t('runnerEdit.hint') });
    const prompt = field(form, t('protocolEditor.questionTextLabel')).createEl('textarea', { attr: { rows: '3' } });
    prompt.value = question.questionText;
    const initialPrompt = prompt.value;
    const list = form.createDiv({ cls: 'rp-question-options' });
    const toolbar = form.createDiv({ cls: 'rp-question-add' });
    const warning = form.createDiv({ cls: 'rp-question-edit-warning', attr: { role: 'status' } });
    const error = form.createDiv({ cls: 'rp-question-edit-error', attr: { role: 'alert' } });
    const buttons = form.createDiv({ cls: 'modal-button-container' });
    const cancel = buttons.createEl('button', { text: t('protocolEditor.cancel') });
    const save = buttons.createEl('button', { text: t('protocolEditor.save'), cls: 'mod-cta' });
    const removeIds = new Set<string>();
    const existing = new Map<string, { id: string; input: HTMLTextAreaElement; initial: string }>();
    const pending = new Map<NewOption, HTMLTextAreaElement>();
    const removable = new Set(removableNodes(graph, question).map(node => node.id));

    const addRow = (kind: string, label: string) => {
      const row = list.createDiv({ cls: 'rp-question-option' });
      row.createSpan({ cls: 'rp-question-chip', text: kind });
      const input = row.createEl('textarea', { cls: 'rp-option-name', attr: { rows: '1', 'aria-label': kind } });
      input.value = label;
      const remove = row.createEl('button', { cls: 'clickable-icon rp-remove-node', attr: { 'aria-label': t('runnerEdit.remove') } });
      setIcon(remove, 'trash-2');
      return { row, input, remove };
    };

    const edges = orderedOutgoingEdges(graph, question.id);
    if (!question.loop && question.optionOrder === undefined) {
      const kinds = ['answer', 'question', 'snippet'];
      const rank = (id: string) => kinds.indexOf(graph.nodes.get(id)!.kind);
      edges.sort((a, b) => rank(a.toNodeId) - rank(b.toNodeId));
    }
    const listed = new Set<string>();
    for (const edge of edges) {
      const node = graph.nodes.get(edge.toNodeId)!;
      const caption = optionCaption(question, edge, node);
      // Parallel edges can share a single node caption. Exits have their own labels.
      if (caption.field !== 'edge') {
        if (listed.has(node.id)) continue;
        listed.add(node.id);
      }
      const kind = edge.isLoopExit && caption.field === 'edge' ? t('runnerEdit.exit')
        : node.kind === 'answer' && node.freeText ? t('runnerEdit.freeText') : t(`protocolEditor.nodeKind.${node.kind}`);
      const { row, input, remove } = addRow(kind, caption.label);
      input.readOnly = caption.field === null;
      existing.set(edge.id, { id: node.id, input, initial: input.value });
      if (!removable.has(node.id)) {
        remove.remove();
        if (caption.field && caption.field !== 'edge') row.createSpan({ cls: 'rp-question-chip', text: t('runnerEdit.shared') });
        continue;
      }
      remove.addEventListener('click', () => {
        const deleted = !removeIds.delete(node.id);
        if (deleted) removeIds.add(node.id);
        input.disabled = deleted;
        row.toggleClass('is-removed', deleted);
        setIcon(remove, deleted ? 'undo-2' : 'trash-2');
        remove.setAttribute('aria-label', t(deleted ? 'runnerEdit.restore' : 'runnerEdit.remove'));
        warning.setText(removeIds.size ? t('runnerEdit.confirmRemove') : '');
        error.setText('');
      });
    }

    for (const kind of ['answer', 'snippet'] as const) {
      const title = t(kind === 'answer' ? 'runnerEdit.answer' : 'runnerEdit.snippet');
      const add = toolbar.createEl('button', { cls: `rp-add-${kind}`, attr: { 'aria-label': title } });
      setIcon(add, 'plus');
      add.createSpan({ text: t(`protocolEditor.nodeKind.${kind}`) });
      add.addEventListener('click', () => {
        if (this.closed || this.saving || this.child) return;
        this.child = new AddOptionModal(this.app, this.options, kind, removeIds, option => {
          this.child = null;
          if (this.closed || !option) return;
          const kind = option.kind === 'answer' && option.freeText ? t('runnerEdit.freeText') : t(`protocolEditor.nodeKind.${option.kind}`);
          const { input, remove, row } = addRow(kind, option.label);
          input.placeholder = option.kind === 'answer' ? option.answerText : option.relativePath;
          pending.set(option, input);
          remove.addEventListener('click', () => { pending.delete(option); row.remove(); error.setText(''); });
          input.focus();
        });
        this.child.open();
      });
    }
    cancel.addEventListener('click', () => this.close());
    save.addEventListener('click', async () => {
      if (this.closed || this.saving || this.child) return;
      const labels = new Map<string, string>();
      for (const [edge, { id, input, initial }] of existing) {
        if (removeIds.has(id) || input.value === initial) continue;
        if (!input.value.trim()) { input.focus(); return error.setText(t('runnerEdit.emptyLabel')); }
        labels.set(edge, input.value.trim());
      }
      const additions: NewOption[] = [];
      for (const [option, input] of pending) {
        if (option.kind === 'answer' && !input.value.trim() && !option.answerText.trim()) {
          input.focus();
          return error.setText(t('runnerEdit.emptyAnswer'));
        }
        if (option.nextId !== null && removeIds.has(option.nextId)) return error.setText(t('runnerEdit.removedTarget'));
        additions.push({ ...option, label: input.value.trim() });
      }
      const changed = prompt.value !== initialPrompt;
      if (!changed && !labels.size && !removeIds.size && !additions.length) return this.close();
      this.saving = true;
      form.disabled = true;
      error.setText('');
      const questionText = changed ? prompt.value : question.questionText;
      const failure = await this.options.save({ questionText, labels, removeIds, additions }).catch(() => t('runnerEdit.failed'));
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
    this.child?.close();
    this.contentEl.empty();
    this.options.onDismiss(this.saved);
  }
}

/** Collect only the details needed for this new branch. Cancel leaves the parent intact. */
class AddOptionModal extends Modal {
  private picker: SnippetTreePicker | null = null;
  private result?: NewOption;
  private closed = false;

  constructor(app: App, private readonly options: QuestionModalOptions, private readonly kind: NewOption['kind'],
    private readonly removed: Set<string>, private readonly finish: (option?: NewOption) => void) {
    super(app);
  }

  onOpen(): void {
    const { graph, question, t, snippetService, snippetFolderPath } = this.options;
    const answer = this.kind === 'answer';
    this.titleEl.setText(t(answer ? 'runnerEdit.answer' : 'runnerEdit.snippet'));
    const form = this.contentEl.createDiv({ cls: 'rp-question-edit' });
    const label = field(form, t(answer ? 'protocolEditor.answerButtonLabelLabel' : 'protocolEditor.snippetNodeLabelLabel'))
      .createEl('input', { type: 'text' });
    const details = form.createDiv();
    const routes = questionContinuations(graph, question).filter(id => id === null || !this.removed.has(id));
    const needsChoice = routes.length > 1;
    if (!routes.includes(null)) routes.push(null);
    const end = t(question.loop ? 'runnerEdit.repeat' : 'runnerEdit.end');
    let next: HTMLSelectElement | undefined;
    if (routes.length === 1) {
      // A dead end or loop return needs no decision from the author.
      form.createDiv({ cls: 'setting-item-description', text: end });
    } else {
      next = field(form, t('runnerEdit.choose')).createEl('select');
      if (needsChoice) next.createEl('option', { text: t('runnerEdit.choose'), attr: { value: '' } });
      const captions = routes.map(id => id === null ? end : nodeLabel(graph.nodes.get(id)!));
      for (const [index, caption] of captions.entries()) {
        const duplicate = captions.indexOf(caption) !== captions.lastIndexOf(caption);
        const text = duplicate && routes[index] !== null ? `${caption} (${routes[index]})` : caption;
        next.createEl('option', { text, attr: { value: String(index) } });
      }
      next.value = needsChoice ? '' : '0';
    }
    const error = form.createDiv({ cls: 'rp-question-edit-error', attr: { role: 'alert' } });
    const buttons = form.createDiv({ cls: 'modal-button-container' });
    buttons.createEl('button', { text: t('protocolEditor.cancel') }).addEventListener('click', () => this.close());
    const add = buttons.createEl('button', { text: t('runnerEdit.add'), cls: 'mod-cta' });
    let collect: (nextId: string | null) => NewOption | undefined;
    if (answer) {
      const text = field(details, t('protocolEditor.answerTextLabel')).createEl('textarea', { attr: { rows: '3' } });
      const toggle = details.createEl('label');
      const free = toggle.createEl('input', { type: 'checkbox' });
      toggle.createSpan({ text: t('protocolEditor.freeTextAnswerLabel') });
      free.addEventListener('change', () => { text.disabled = free.checked; });
      collect = nextId => {
        const answerText = free.checked ? '' : text.value;
        if (!label.value.trim() && !answerText.trim()) return undefined;
        return { kind: 'answer', label: label.value, answerText, freeText: free.checked, nextId };
      };
    } else {
      const summary = details.createDiv({ cls: 'rp-question-edit-target', text: t('protocolEditor.snippetTargetHelp') });
      let target: SnippetTreePickerResult | undefined;
      this.picker = new SnippetTreePicker({
        app: this.app, snippetService, container: details.createDiv({ cls: 'rp-stp-inline-host' }), t,
        rootPath: snippetFolderPath, mode: 'both', onSelect: result => {
          if (this.closed) return;
          target = result;
          error.setText('');
          summary.setText(result.relativePath);
        },
      });
      void this.picker.mount().catch(() => { if (!this.closed) error.setText(t('runnerEdit.pickSnippet')); });
      collect = nextId => target && { kind: 'snippet', label: label.value, target: target.kind, relativePath: target.relativePath, nextId };
    }
    add.addEventListener('click', () => {
      if (this.closed) return;
      const nextId = next?.value === '' ? undefined : routes[Number(next?.value ?? 0)];
      if (nextId === undefined) { next?.focus(); return error.setText(t('runnerEdit.choose')); }
      this.result = collect(nextId);
      if (!this.result) return error.setText(t(answer ? 'runnerEdit.emptyAnswer' : 'runnerEdit.pickSnippet'));
      this.close();
    });
    label.focus();
  }

  onClose(): void {
    this.closed = true;
    this.picker?.unmount();
    this.contentEl.empty();
    this.finish(this.result);
  }
}
