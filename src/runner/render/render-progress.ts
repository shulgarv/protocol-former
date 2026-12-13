import type { Translator } from '../../i18n';

/** Create the bar once per mount and update it in place on each render. */
export function createProgressBar(header: HTMLElement, t: Translator): (percent: number) => void {
  const bar = header.createDiv({
    cls: 'rp-runner-session-progress',
    attr: { role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' },
  });
  const track = bar.createDiv({ cls: 'rp-runner-session-progress-track' });
  const fill = track.createDiv({ cls: 'rp-runner-session-progress-fill' });
  const text = bar.createDiv({ cls: 'rp-runner-session-progress-text' });

  return (percent) => {
    fill.style.width = `${percent}%`;
    text.setText(`${percent}%`);
    bar.setAttribute('aria-valuenow', String(percent));
    bar.setAttribute('aria-label', t('protocolRunner.progressLabel', { percent: String(percent) }));
  };
}
