import type { Translator } from '../../i18n';
import type { RunnerKeyContext } from '../keymap';
import type { RunnerOptionTarget } from '../option-target';
import { shortcutKeys, type RunnerShortcut, type ShortcutOverrides } from '../shortcuts';

const MAX_NUMBERED_OPTIONS = 9;

/** Hiding hints keeps the shortcuts. A draft write suspends them on the existing question. */
export function applyOptionBadges(options: readonly RunnerOptionTarget[], enabled: boolean): void {
  options.slice(0, MAX_NUMBERED_OPTIONS).forEach((option, index) => {
    if (!enabled) {
      option.element.removeAttribute('data-rp-key');
      option.element.removeAttribute('aria-keyshortcuts');
      return;
    }
    const key = String(index + 1);
    option.element.setAttribute('data-rp-key', key);
    option.element.setAttribute('aria-keyshortcuts', key);
  });
}

/** A null context hides the row without changing the registered shortcuts. */
export function createKeyHints(footer: HTMLElement, t: Translator): (context: RunnerKeyContext | null, overrides?: ShortcutOverrides) => void {
  const row = footer.createDiv({
    cls: 'rp-runner-key-hints',
    attr: { role: 'group', 'aria-label': t('protocolRunner.hintsLabel') },
  });
  function hint(keys: string, label: string): void {
    if (!keys) return;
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

    const shortcut = (action: RunnerShortcut) => shortcutKeys(action, overrides).join(' / ');
    if (context.mode === 'ready') {
      const last = Math.min(context.optionCount, MAX_NUMBERED_OPTIONS);
      if (last > 0) hint(last === 1 ? '1' : `1–${last}`, t('protocolRunner.hintChoose'));
      if (context.canStepBack) hint(shortcut('back'), t('protocolRunner.hintBack'));
      if (context.canRedo) hint(shortcut('redo'), t('protocolRunner.hintRedo'));
      if (context.canSkip) hint(shortcut('skip'), t('protocolRunner.hintSkip'));
      if (context.canEdit) hint(shortcut('edit'), t('runnerEdit.title'));
      hint(shortcut('focus-note'), t('protocolRunner.hintNote'));
      if (context.hasConclusionDraft) hint(shortcut('focus-conclusion'), t('protocolRunner.hintConclusion'));
      if (context.canInsertConclusion) hint(shortcut('insert-conclusion'), t('protocolRunner.hintInsert'));
      hint(shortcut('toggle-hints'), t('protocolRunner.hintHints'));
    }
    hint(shortcut('close'), t('protocolRunner.hintClose'));
  };
}
