import { setIcon } from 'obsidian';
import { createButton } from '../../utils/dom-helpers';
import type { Translator } from '../../i18n';

interface RunnerFooterOptions {
  showBack: boolean;
  onBack: () => void;
  showSkip?: boolean;
  onSkip?: () => void;
  showRedo?: boolean;
  onRedo?: () => void;
  onEdit?: () => void;
  /** Translation function for aria-labels. Defaults to English. */
  t?: Translator;
}

export interface RunnerFooterHost {
  bindClick(el: HTMLElement, handler: (ev: MouseEvent) => void): void;
}

const fallbackT: Translator = (key) => key;

export function renderRunnerFooter(
  zone: HTMLElement,
  host: RunnerFooterHost,
  options: RunnerFooterOptions,
): void {
  if (!options.showBack && options.showSkip !== true && options.showRedo !== true && !options.onEdit) return;

  const t = options.t ?? fallbackT;
  const footerRow = zone.createDiv({ cls: 'rp-runner-footer-row' });
  function addButton(cls: string, icon: string, label: string, activate: () => void): void {
    const button = createButton(footerRow, {
      cls: `${cls} rp-runner-icon-btn`,
      attr: { 'aria-label': label },
    });
    setIcon(button, icon);
    host.bindClick(button, () => {
      // Disable synchronously; the host guards against stale actions across renders.
      button.disabled = true;
      activate();
    });
  }

  if (options.onEdit) {
    const edit = createButton(footerRow, {
      cls: 'rp-edit-question-btn rp-runner-icon-btn',
      attr: { 'aria-label': t('runnerEdit.title') },
    });
    setIcon(edit, 'pencil');
    host.bindClick(edit, options.onEdit);
  }
  if (options.showBack) {
    addButton('rp-step-back-btn', 'arrow-left', t('protocolRunner.stepBack'), options.onBack);
  }
  if (options.showRedo && options.onRedo) {
    addButton('rp-step-redo-btn', 'redo', t('protocolRunner.stepRedo'), options.onRedo);
  }
  if (options.showSkip && options.onSkip) {
    addButton('rp-skip-btn', 'skip-forward', t('protocolRunner.stepSkip'), options.onSkip);
  }
}
