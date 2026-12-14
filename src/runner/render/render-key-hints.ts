import type { Translator } from '../../i18n';
import type { RunnerKeyContext } from '../keymap';
import type { RunnerOptionTarget } from '../option-target';
import { shortcut, type ShortcutOverrides } from '../shortcuts';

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
export function createKeyHints(footer: HTMLElement, t: Translator): (context: RunnerKeyContext | null, overrides?: ShortcutOverrides) => void {
  const row = footer.createDiv({
    cls: 'rp-runner-key-hints',
    attr: { role: 'group', 'aria-label': t('protocolRunner.hintsLabel') },
  });
  function hint(keys: string, label: string): void {
    const chip = row.createSpan({ cls: 'rp-runner-key-hint' });
    chip.createEl('kbd', { cls: 'rp-runner-key-hint-key', text: keys });
    chip.createSpan({ cls: 'rp-runner-key-hint-label', text: label });
  }

  return (context, overrides) => {
    row.empty();
    // Escape during a write only reports that the runner is busy; it cannot close it.
    const hidden = context === null || context.mode === 'writing';
    row.toggleClass('is-hidden', hidden);
    if (hidden) return;

    if (context.mode === 'ready') {
      const last = Math.min(context.optionCount, MAX_NUMBERED_OPTIONS);
      if (last > 0) hint(last === 1 ? '1' : `1–${last}`, t('protocolRunner.hintChoose'));
      if (context.canStepBack) hint(shortcut('back', overrides), t('protocolRunner.hintBack'));
      if (context.canRedo) hint(shortcut('redo', overrides), t('protocolRunner.hintRedo'));
      if (context.canSkip) hint(shortcut('skip', overrides), t('protocolRunner.hintSkip'));
      if (context.canEdit) hint(shortcut('edit', overrides), t('runnerEdit.title'));
      if (context.hasFreeTextOption) hint(shortcut('focus-free-text', overrides), t('protocolRunner.hintFreeText'));
      if (context.hasConclusionDraft) hint(shortcut('focus-conclusion', overrides), t('protocolRunner.hintConclusion'));
      if (context.canInsertConclusion) hint(shortcut('insert-conclusion', overrides), t('protocolRunner.hintInsert'));
      hint(shortcut('toggle-hints', overrides), t('protocolRunner.hintHints'));
    }
    hint(shortcut('close', overrides), t('protocolRunner.hintClose'));
  };
}
