import type { Translator } from '../i18n';

/** Both template and session editors keep at least one block. Nonempty blocks
 * must be emptied (or their items moved) before removal. */
export function createBlockHeading(parent: HTMLElement, t: Translator, title: string, index: number,
  count: number, change: () => void, arrange: (target: number | null) => void) {
  const head = parent.createDiv({ cls: 'rp-draft-heading' });
  const input = head.createEl('input', {
    cls: 'rp-draft-title', attr: { type: 'text', placeholder: t('runnerDraft.blockTitle'), 'aria-label': t('runnerDraft.blockTitle') },
  });
  input.value = title;
  input.addEventListener('input', change);
  function button(label: string, text: string, target: number | null) {
    const el = head.createEl('button', { text, cls: 'rp-draft-arrange', attr: { type: 'button', 'aria-label': label } });
    el.addEventListener('click', () => { if (!el.disabled) arrange(target); });
    return el;
  }
  if (count > 1) {
    button(t('runnerDraft.blockUp'), '↑', index - 1).disabled = index === 0;
    button(t('runnerDraft.blockDown'), '↓', index + 1).disabled = index === count - 1;
  }
  const remove = count > 1 ? button(t('runnerDraft.removeEmptyBlock'), '×', null) : null;
  return { head, input, remove };
}
