import { CSS_CLASS } from '../../constants/css-classes';
import type { Translator } from '../../i18n';
import { createButton } from '../../utils/dom-helpers';

export type WriteStatus =
  | { kind: 'writing' }
  | { kind: 'failed' | 'uncertain' | 'draft'; text: string };

interface WriteStatusHost {
  t: Translator;
  onRetry(): void;
  onCopy(text: string): void;
}

/** Only automatic output needs a preview; the draft editor stays visible. */
export function renderWriteStatus(
  content: HTMLElement,
  actions: HTMLElement,
  status: WriteStatus,
  { t, onRetry, onCopy }: WriteStatusHost,
): void {
  if (status.kind === 'writing') {
    content.createEl('p', { text: t('protocolRunner.processing'), cls: CSS_CLASS.EMPTY_STATE_BODY });
    return;
  }

  if (status.kind === 'draft') {
    content.createEl('p', { text: t('runnerDraft.insertUncertain') });
  } else {
    content.createEl('p', {
      text: t(status.kind === 'uncertain' ? 'inlineRunner.noteWriteUncertain' : 'inlineRunner.noteWriteFailed'),
      cls: CSS_CLASS.EMPTY_STATE_BODY,
    });
    content.createEl('pre', { text: status.text });
  }

  const retry = createButton(actions, {
    text: t(status.kind === 'draft' ? 'runnerDraft.insert' : 'inlineRunner.retryNoteWrite'),
    cls: 'rp-answer-btn',
  });
  retry.addEventListener('click', onRetry);
  const copy = createButton(actions, { text: t('selfCheck.copyResult'), cls: 'rp-answer-btn' });
  copy.addEventListener('click', () => onCopy(status.text));
}
