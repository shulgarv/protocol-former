import { attachTextExpansion } from '../../expansion/textarea';
import type { AnswerNode } from '../../graph/graph-model';
import type { Translator } from '../../i18n';
import { createButton, createTextarea, growAutoTextarea } from '../../utils/dom-helpers';
import type { RunnerOptionTarget } from '../option-target';

export interface OptionHost {
  bindClick(el: HTMLElement, handler: (ev: MouseEvent) => void): void;
  bindInput(el: HTMLTextAreaElement, handler: (ev: Event) => void): void;
  bindKeydown(el: HTMLTextAreaElement, handler: (ev: KeyboardEvent) => void): void;
  registerOption(option: RunnerOptionTarget): void;
  scheduleTextareaResize(textarea: HTMLTextAreaElement, resize: () => void): void;
  renderError(messages: string[]): void;
  getAnswerDraft(answerId: string): string;
  onAnswerDraftChange(answerNode: AnswerNode, value: string): boolean;
  getAnswerError(answerId: string): string | undefined;
  getAnswerFocusRequest(): string | null;
  requestAnswerFocus(answerId: string, textarea: HTMLTextAreaElement, explicitRequest: boolean): void;
  t: Translator;
}

/** One render pass across all option groups. Only registered actions count for autofocus. */
export class OptionRenderer {
  private count = 0;
  private readonly fields: { answerId: string; textarea: HTMLTextAreaElement }[] = [];

  constructor(private readonly host: OptionHost) {}

  private register(option: RunnerOptionTarget): void {
    this.host.registerOption(option);
    this.count++;
  }

  bindButton(button: HTMLButtonElement, choose: () => void | Promise<void>): void {
    const activate = (): void => { void choose(); };
    this.host.bindClick(button, activate);
    this.register({ element: button, activate });
  }

  /** The caller binds submission to the answer node or the exact loop edge. */
  addFreeText(parent: HTMLElement, answer: AnswerNode, onSubmit: (value: string) => void | Promise<void>): void {
    const host = this.host;
    const row = parent.createDiv({ cls: 'rp-free-text-answer' });
    const label = row.createEl('label', { cls: 'rp-free-text-answer-label' });
    label.createSpan({
      cls: 'rp-free-text-answer-prompt',
      text: answer.displayLabel ?? answer.answerText,
    });
    const textarea = createTextarea(label, {
      cls: 'rp-free-text-answer-textarea',
      attr: { rows: 1 },
    });
    attachTextExpansion(textarea);
    textarea.value = host.getAnswerDraft(answer.id);

    let alertElement: HTMLElement | null = null;
    const error = host.getAnswerError(answer.id);
    if (error !== undefined) {
      textarea.setAttribute('aria-invalid', 'true');
      alertElement = row.createEl('p', {
        cls: 'rp-free-text-answer-error',
        text: error,
        attr: { role: 'alert' },
      });
    }

    const controls = row.createDiv({ cls: 'rp-free-text-answer-controls' });
    const submitButton = createButton(controls, {
      cls: 'rp-free-text-answer-submit',
      text: host.t('protocolRunner.freeTextSubmit'),
      attr: { type: 'button' },
    });
    const resize = (): void => growAutoTextarea(textarea);
    host.bindInput(textarea, () => {
      if (!host.onAnswerDraftChange(answer, textarea.value)) return;
      textarea.removeAttribute('aria-invalid');
      alertElement?.remove();
      alertElement = null;
      resize();
    });

    // Click, Shift+Enter and Ctrl+Space submit the same live value. A digit only focuses.
    const submit = (): void => { void onSubmit(textarea.value); };
    host.bindKeydown(textarea, (event) => {
      if (event.key !== 'Enter' || !event.shiftKey) return;
      event.preventDefault();
      submit();
    });
    host.bindClick(submitButton, submit);
    this.register({ element: row, keyboardElement: textarea, activate: () => textarea.focus(), submit });
    this.fields.push({ answerId: answer.id, textarea });
    host.scheduleTextareaResize(textarea, resize);
  }

  requestFocus(): void {
    const requested = this.host.getAnswerFocusRequest();
    // Match the projected fields, including a standalone Answer at session start.
    for (const { answerId, textarea } of this.fields) {
      const explicit = requested === answerId;
      if (explicit || this.count === 1) this.host.requestAnswerFocus(answerId, textarea, explicit);
    }
  }
}
