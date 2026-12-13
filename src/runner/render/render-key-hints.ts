import type { Translator } from '../../i18n';
import type { RunnerKeyContext } from '../keymap';
import type { RunnerOptionTarget } from '../option-target';

const MAX_NUMBERED_OPTIONS = 9;

/** Hiding hints keeps the shortcuts. A draft write suspends them on the existing question. */
export function applyOptionBadges(options: readonly RunnerOptionTarget[], enabled: boolean): void {
  options.slice(0, MAX_NUMBERED_OPTIONS).forEach((option, index) => {
    const target = option.keyboardElement ?? option.element;
    if (!enabled) {
      option.element.removeAttribute('data-rp-key');
      target.removeAttribute('aria-keyshortcuts');
      return;
    }
    const key = String(index + 1);
    option.element.setAttribute('data-rp-key', key);
    target.setAttribute('aria-keyshortcuts', key);
  });
}

/** A null context hides the row without changing the registered shortcuts. */
export function createKeyHints(footer: HTMLElement, t: Translator): (context: RunnerKeyContext | null) => void {
  const row = footer.createDiv({
    cls: 'rp-runner-key-hints',
    attr: { role: 'group', 'aria-label': t('protocolRunner.hintsLabel') },
  });
  function hint(keys: string, label: string): void {
    const chip = row.createSpan({ cls: 'rp-runner-key-hint' });
    chip.createEl('kbd', { cls: 'rp-runner-key-hint-key', text: keys });
    chip.createSpan({ cls: 'rp-runner-key-hint-label', text: label });
  }

  return (context) => {
    row.empty();
    // Escape during a write only reports that the runner is busy; it cannot close it.
    const hidden = context === null || context.mode === 'writing';
    row.toggleClass('is-hidden', hidden);
    if (hidden) return;

    if (context.mode === 'ready') {
      const last = Math.min(context.optionCount, MAX_NUMBERED_OPTIONS);
      if (last > 0) hint(last === 1 ? '1' : `1–${last}`, t('protocolRunner.hintChoose'));
      if (context.canStepBack) hint('Z', t('protocolRunner.hintBack'));
      if (context.canRedo) hint('X', t('protocolRunner.hintRedo'));
      if (context.canSkip) hint('S', t('protocolRunner.hintSkip'));
      if (context.hasFreeTextOption) hint('F', t('protocolRunner.hintFreeText'));
      if (context.hasConclusionDraft) hint('C', t('protocolRunner.hintConclusion'));
      if (context.canInsertConclusion) hint('V', t('protocolRunner.hintInsert'));
      hint('H', t('protocolRunner.hintHints'));
    }
    hint('Esc', t('protocolRunner.hintClose'));
  };
}
