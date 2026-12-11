// views/snippet-chip-editor.ts
// Phase 33 (MODAL-06): Reusable placeholder chip editor extracted from legacy
// SnippetManagerView. This module owns ZERO plugin/view state — the caller
// passes a Markdown template draft, which is mutated in place, and an onChange
// callback invoked after every user-visible mutation so the consumer can
// track `hasUnsavedChanges` for the modal guard (MODAL-08).
//
// Transformation contract (per 33-PATTERNS.md):
//   - No plugin or app references (pure DOM + draft mutation)
//   - No `registerDomEvent` — bare `addEventListener` tracked in a listeners
//     array so destroy() can detach everything and empty the container.
//   - No path derivation — the modal save handler (Plan 03) owns path logic.
//   - insertAtCursor and PH_COLOR are module-local helpers (not exported).

import type { MdTemplateSnippet, SnippetPlaceholder } from '../snippets/snippet-model';
import { tokenizeMdTemplate } from '../snippets/snippet-model';
import { defaultT, type Translator } from '../i18n';

// --- Module-local helpers (copied verbatim from legacy snippet-manager-view.ts) ---

function insertAtCursor(textarea: HTMLTextAreaElement, text: string): void {
  const start = textarea.selectionStart ?? textarea.value.length;
  const end = textarea.selectionEnd ?? start;
  textarea.value = textarea.value.substring(0, start) + text + textarea.value.substring(end);
  textarea.selectionStart = start + text.length;
  textarea.selectionEnd = start + text.length;
  textarea.dispatchEvent(new Event('input'));
}

// Phase 27 D-02 / Phase 52 D-01: fixed colour bar per placeholder type (narrowed to 2)
const PH_COLOR: Record<SnippetPlaceholder['type'], string> = {
  'free-text':    'var(--color-cyan)',
  'choice':       'var(--color-orange)',
};

// --- Public surface ---------------------------------------------------------

export interface ChipEditorHandle {
  /** Detach event listeners and clear the container. Called on modal close. */
  destroy(): void;
}

interface MountChipEditorOptions {
  /**
   * Phase 33 gap-fix: when mounted inside SnippetEditorModal the modal owns
   * the Name field. Set true to skip the chip editor's own Name section so
   * there's no duplicated input.
   */
  skipName?: boolean;
  /**
   * Phase 84 (I18N-02): translator used for any user-facing copy emitted by
   * the chip editor (currently the choice-placeholder separator label).
   * Optional so existing standalone callers keep working with English.
   */
  t?: Translator;
}

type ListenerTuple = {
  el: EventTarget;
  type: string;
  handler: EventListenerOrEventListenerObject;
};

/**
 * Phase 33 (MODAL-06): Reusable placeholder chip editor.
 *
 * The caller owns the `draft` — this helper mutates it in-place as the user
 * edits, and calls `onChange()` after every mutation so the caller can track
 * `hasUnsavedChanges`.
 *
 * The container is emptied on mount; the returned handle's `destroy()`
 * removes all listeners and empties the container again.
 */
type EditableTemplateSnippet = MdTemplateSnippet;

export function mountChipEditor(
  container: HTMLElement,
  draft: EditableTemplateSnippet,
  onChange: () => void,
  options: MountChipEditorOptions = {},
): ChipEditorHandle {
  container.empty();
  const listeners: ListenerTuple[] = [];
  const skipName = options.skipName === true;
  const t: Translator = options.t ?? defaultT;

  // Local helper: track listeners for destroy()
  const on = <K extends keyof HTMLElementEventMap>(
    el: HTMLElement,
    type: K,
    handler: (ev: HTMLElementEventMap[K]) => void,
  ): void => {
    el.addEventListener(type, handler as EventListener);
    listeners.push({ el, type, handler: handler as EventListener });
  };
  const onRaw = (el: EventTarget, type: string, handler: EventListener): void => {
    el.addEventListener(type, handler);
    listeners.push({ el, type, handler });
  };

  // --- Name section ---
  // Phase 33 gap-fix: skipped when mounted inside SnippetEditorModal (the modal
  // owns the Name field). Standalone callers still get the Name input.
  if (!skipName) {
    const nameSection = container.createDiv({ cls: 'rp-snippet-form-section rp-stack' });
    const nameLabel = nameSection.createEl('label');
    nameLabel.textContent = t('snippetEditor.name');
    nameLabel.htmlFor = 'rp-snippet-name-input';
    const nameInput = nameSection.createEl('input', { type: 'text' });
    nameInput.id = 'rp-snippet-name-input';
    nameInput.value = draft.name;
    nameInput.placeholder = t('snippetEditor.namePlaceholder');
    on(nameInput, 'input', () => {
      draft.name = nameInput.value;
      onChange();
    });
  }

  // --- Template section ---
  const templateSection = container.createDiv({ cls: 'rp-snippet-form-section rp-stack' });
  const templateLabel = templateSection.createEl('label');
  templateLabel.textContent = t('snippetEditor.template');
  templateLabel.htmlFor = 'rp-snippet-template-input';
  const templateArea = templateSection.createEl('textarea');
  templateArea.id = 'rp-snippet-template-input';
  templateArea.value = draft.template;
  templateArea.placeholder = t('snippetEditor.templatePlaceholder');
  on(templateArea, 'input', () => {
    draft.template = templateArea.value;
    refreshOrphanBadges(draft, placeholderList, t);
    onChange();
  });

  // --- [+ add placeholder] button and inline mini-form (D-04) ---
  const addPlaceholderBtn = templateSection.createEl('button', { text: t('snippetEditor.addPlaceholder') });
  addPlaceholderBtn.setAttribute('type', 'button');
  const addPlaceholderForm = templateSection.createDiv({ cls: 'rp-add-placeholder-form' });
  addPlaceholderForm.toggleClass('rp-chip-form-hidden', true);

  const miniLabelEl = addPlaceholderForm.createEl('label');
  miniLabelEl.textContent = t('snippetEditor.placeholderLabel');
  miniLabelEl.htmlFor = 'rp-add-ph-label';
  const miniLabelInput = addPlaceholderForm.createEl('input', { type: 'text' });
  miniLabelInput.id = 'rp-add-ph-label';
  miniLabelInput.placeholder = t('snippetEditor.placeholderLabelPlaceholder');

  const miniTypeLabel = addPlaceholderForm.createEl('label');
  miniTypeLabel.textContent = t('snippetEditor.type');
  miniTypeLabel.htmlFor = 'rp-add-ph-type';
  const miniTypeSelect = addPlaceholderForm.createEl('select');
  miniTypeSelect.id = 'rp-add-ph-type';
  const phTypes: Array<{ value: SnippetPlaceholder['type']; label: string }> = [
    { value: 'free-text', label: t('snippetEditor.placeholderTypeFreeText') },
    { value: 'choice', label: t('snippetEditor.placeholderTypeChoice') },
  ];
  for (const { value, label } of phTypes) {
    const opt = miniTypeSelect.createEl('option', { text: label });
    opt.value = value;
  }

  const miniChoiceSection = addPlaceholderForm.createDiv({ cls: 'rp-snippet-form-section rp-stack rp-add-choice-options' });
  miniChoiceSection.toggleClass('rp-chip-form-hidden', true);
  miniChoiceSection.createEl('label', { text: t('snippetEditor.optionsLabel') });
  const miniChoiceList = miniChoiceSection.createDiv({ cls: 'rp-option-list' });
  let miniChoiceOptions: string[] = [];

  const renderMiniChoiceOptions = (): void => {
    miniChoiceList.empty();
    miniChoiceOptions.forEach((opt, oi) => {
      const optRow = miniChoiceList.createDiv({ cls: 'rp-option-row' });
      const optLabel = optRow.createEl('label', { cls: 'rp-chip-option-label-hidden' });
      optLabel.htmlFor = `rp-add-opt-${oi}`;
      optLabel.textContent = t('snippetEditor.optionNumber', { n: String(oi + 1) });
      const optInput = optRow.createEl('input', { type: 'text' });
      optInput.id = `rp-add-opt-${oi}`;
      optInput.value = opt;
      optInput.placeholder = t('snippetEditor.optionNumber', { n: String(oi + 1) });
      on(optInput, 'input', () => {
        miniChoiceOptions[oi] = optInput.value;
      });
      const removeOptBtn = optRow.createEl('button', { text: '×' });
      removeOptBtn.setAttribute('type', 'button');
      removeOptBtn.setAttribute('aria-label', t('snippetEditor.removeOptionAria', { label: opt || t('snippetEditor.optionNumber', { n: String(oi + 1) }) }));
      on(removeOptBtn, 'click', () => {
        miniChoiceOptions.splice(oi, 1);
        renderMiniChoiceOptions();
      });
    });
  };

  const miniAddOptionBtn = miniChoiceSection.createEl('button', { text: t('snippetEditor.addOptionBtn') });
  miniAddOptionBtn.setAttribute('type', 'button');
  on(miniAddOptionBtn, 'click', () => {
    miniChoiceOptions.push('');
    renderMiniChoiceOptions();
    const inputs = miniChoiceList.querySelectorAll('input');
    (inputs[inputs.length - 1] as HTMLInputElement | undefined)?.focus();
  });

  const syncMiniChoiceVisibility = (): void => {
    miniChoiceSection.toggleClass('rp-chip-form-hidden', miniTypeSelect.value !== 'choice');
  };
  on(miniTypeSelect, 'change', () => {
    if (miniTypeSelect.value === 'choice' && miniChoiceOptions.length === 0) {
      miniChoiceOptions.push('');
      renderMiniChoiceOptions();
    }
    syncMiniChoiceVisibility();
  });

  const miniActionRow = addPlaceholderForm.createDiv({ cls: 'rp-chip-row-flex' });

  const miniAddBtn = miniActionRow.createEl('button', { text: t('snippetEditor.addOption') });
  miniAddBtn.addClass('mod-cta');
  miniAddBtn.setAttribute('type', 'button');
  const miniCancelBtn = miniActionRow.createEl('button', { text: t('snippetEditor.cancel') });
  miniCancelBtn.setAttribute('type', 'button');

  // Placeholder list (built/rebuilt below)
  const placeholderSection = container.createDiv({ cls: 'rp-snippet-form-section rp-stack' });
  const placeholderHeading = placeholderSection.createEl('label');
  placeholderHeading.textContent = t('snippetEditor.placeholders');
  const placeholderList = placeholderSection.createDiv({ cls: 'rp-placeholder-list' });

  // Wire [+ add placeholder] button: show mini-form
  on(addPlaceholderBtn, 'click', () => {
    addPlaceholderForm.toggleClass('rp-chip-form-hidden', false);
    miniLabelInput.value = '';
    miniTypeSelect.value = 'free-text';
    miniChoiceOptions = [];
    renderMiniChoiceOptions();
    syncMiniChoiceVisibility();
    miniLabelInput.focus();
  });

  // Wire [Add] in mini-form
  on(miniAddBtn, 'click', () => {
    const rawLabel = miniLabelInput.value.trim();
    if (!rawLabel) { miniLabelInput.focus(); return; }
    // Inline slugify to avoid importing slugifyLabel — keeps module lean and
    // matches the legacy behaviour (the same regex used by snippet-model).
    const slug = rawLabel
      .toLowerCase()
      .trim()
      .replace(/[^\p{L}\p{N}]+/gu, '-')
      .replace(/^-+|-+$/g, '');
    if (!slug) { miniLabelInput.focus(); return; }

    const phType = miniTypeSelect.value as SnippetPlaceholder['type'];
    const newPh: SnippetPlaceholder = {
      id: slug,
      label: rawLabel,
      type: phType,
      ...(phType === 'choice' ? { options: miniChoiceOptions.slice() } : {}),
    };

    draft.placeholders.push(newPh);
    insertAtCursor(templateArea, `{{${slug}}}`);
    draft.template = templateArea.value;

    addPlaceholderForm.toggleClass('rp-chip-form-hidden', true);
    renderPlaceholderList();
    onChange();
  });

  // Wire [Cancel] in mini-form
  on(miniCancelBtn, 'click', () => {
    addPlaceholderForm.toggleClass('rp-chip-form-hidden', true);
  });

  // --- Placeholder list rendering ------------------------------------------
  //
  // These are closures (not methods) so destroy() can sever them cleanly.
  // Chip-level listeners are added via onRaw() so they land in the
  // tracked-listeners array just like top-level ones.

  function renderPlaceholderList(): void {
    placeholderList.empty();
    for (let i = 0; i < draft.placeholders.length; i++) {
      const ph = draft.placeholders[i];
      if (!ph) continue;
      renderPlaceholderChip(ph, i);
    }
    refreshOrphanBadges(draft, placeholderList, t);
  }

  function renderPlaceholderChip(ph: SnippetPlaceholder, index: number): void {
    const chip = placeholderList.createDiv({ cls: 'rp-placeholder-chip' });
    chip.style.borderLeftColor = PH_COLOR[ph.type] ?? 'transparent';
    chip.setAttribute('draggable', 'true');

    const handle = chip.createSpan({ cls: 'rp-placeholder-chip-handle' });
    handle.textContent = '⠿'; // Non-translatable drag-handle symbol
    handle.setAttribute('aria-label', t('snippetEditor.dragReorderAria', { label: ph.label }));

    const labelSpan = chip.createSpan({ cls: 'rp-placeholder-chip-label' });
    labelSpan.textContent = ph.label; // User-authored content, not a UI string

    const badge = chip.createSpan({ cls: 'rp-placeholder-chip-badge' });
    badge.textContent = ph.type; // Internal enum value, not a UI label

    const removeBtn = chip.createEl('button', {
      cls: 'rp-placeholder-chip-remove',
      text: '×', // Non-translatable removal symbol
    });
    removeBtn.setAttribute('type', 'button');
    removeBtn.setAttribute('aria-label', t('snippetEditor.removePlaceholderAria', { label: ph.label }));

    chip.dataset['dragIndex'] = String(index);

    onRaw(chip, 'dragstart', ((e: DragEvent) => {
      e.dataTransfer?.setData('text/plain', chip.dataset['dragIndex'] ?? String(index));
    }) as EventListener);
    onRaw(chip, 'dragover', ((e: DragEvent) => {
      e.preventDefault();
      chip.addClass('drag-over');
    }) as EventListener);
    onRaw(chip, 'dragenter', ((e: DragEvent) => {
      e.preventDefault();
      chip.addClass('drag-over');
    }) as EventListener);
    onRaw(chip, 'dragleave', ((e: DragEvent) => {
      if (chip.contains(e.relatedTarget as Node | null)) return;
      chip.removeClass('drag-over');
    }) as EventListener);
    onRaw(chip, 'drop', ((e: DragEvent) => {
      e.preventDefault();
      chip.removeClass('drag-over');
      const fromStr = e.dataTransfer?.getData('text/plain');
      const from = fromStr !== undefined ? parseInt(fromStr, 10) : -1;
      const to = parseInt(chip.dataset['dragIndex'] ?? '-1', 10);
      if (isNaN(from) || isNaN(to) || from === to || from < 0 || to < 0) return;
      if (from >= draft.placeholders.length || to >= draft.placeholders.length) return;
      const [moved] = draft.placeholders.splice(from, 1);
      if (moved) draft.placeholders.splice(to, 0, moved);
      renderPlaceholderList();
      onChange();
    }) as EventListener);
    onRaw(chip, 'dragend', (() => {
      placeholderList.querySelectorAll('.drag-over').forEach(el => (el as HTMLElement).removeClass('drag-over'));
    }) as EventListener);

    on(chip, 'click', (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (
        target === removeBtn ||
        target.closest('.rp-placeholder-chip-handle') ||
        target.closest('.rp-placeholder-expanded')
      ) return;
      chip.toggleClass('is-expanded', !chip.hasClass('is-expanded'));
      if (chip.hasClass('is-expanded')) {
        renderExpandedPlaceholder(ph, chip, labelSpan, badge);
      } else {
        chip.querySelector('.rp-placeholder-expanded')?.remove();
      }
    });

    on(removeBtn, 'click', (e: MouseEvent) => {
      e.stopPropagation();
      draft.placeholders.splice(index, 1);
      renderPlaceholderList();
      onChange();
    });
  }

  function renderExpandedPlaceholder(
    ph: SnippetPlaceholder,
    row: HTMLElement,
    labelSpan: HTMLElement,
    badge: HTMLElement,
  ): void {
    const existing = row.querySelector('.rp-placeholder-expanded');
    if (existing) existing.remove();

    const expanded = row.createDiv({ cls: 'rp-placeholder-expanded' });
    on(expanded, 'click', (e: MouseEvent) => { e.stopPropagation(); });

    // Label field
    const labelSec = expanded.createDiv({ cls: 'rp-snippet-form-section rp-stack' });
    const labelLbl = labelSec.createEl('label');
    labelLbl.textContent = t('snippetEditor.placeholderLabel');
    labelLbl.htmlFor = `rp-ph-label-${ph.id}`;
    const labelInput = labelSec.createEl('input', { type: 'text' });
    labelInput.id = `rp-ph-label-${ph.id}`;
    labelInput.value = ph.label;
    on(labelInput, 'input', () => {
      ph.label = labelInput.value;
      labelSpan.textContent = ph.label; // User-authored content, not a UI string
      onChange();
    });

    // Type dropdown
    const typeSec = expanded.createDiv({ cls: 'rp-snippet-form-section rp-stack' });
    const typeLbl = typeSec.createEl('label');
    typeLbl.textContent = t('snippetEditor.type');
    typeLbl.htmlFor = `rp-ph-type-${ph.id}`;
    const typeSelect = typeSec.createEl('select');
    typeSelect.id = `rp-ph-type-${ph.id}`;
    const phTypesLocal: Array<{ value: SnippetPlaceholder['type']; label: string }> = [
      { value: 'free-text', label: t('snippetEditor.placeholderTypeFreeText') },
      { value: 'choice', label: t('snippetEditor.placeholderTypeChoice') },
    ];
    for (const { value, label } of phTypesLocal) {
      const opt = typeSelect.createEl('option', { text: label });
      opt.value = value;
    }
    typeSelect.value = ph.type;
    on(typeSelect, 'change', () => {
      ph.type = typeSelect.value as SnippetPlaceholder['type'];
      badge.textContent = ph.type; // Internal enum value, not a UI label
      if (ph.type === 'choice') {
        if (!ph.options) ph.options = [];
      } else {
        // free-text: drop choice-only fields
        ph.options = undefined;
        ph.separator = undefined;
      }
      renderExpandedPlaceholder(ph, row, labelSpan, badge);
      onChange();
    });

    // Options list (D-06)
    const optionsSec = expanded.createDiv({ cls: 'rp-snippet-form-section rp-stack' });
    const optionsLbl = optionsSec.createEl('label');
    optionsLbl.textContent = t('snippetEditor.optionsLabel');
    const optionList = optionsSec.createDiv({ cls: 'rp-option-list' });

    if (!ph.options) ph.options = [];

    const renderOptionRows = (): void => {
      optionList.empty();
      const options = ph.options ?? [];
      options.forEach((opt, oi) => {
        const optRow = optionList.createDiv({ cls: 'rp-option-row' });
        const optLabel = optRow.createEl('label', { cls: 'rp-chip-option-label-hidden' });
        optLabel.htmlFor = `rp-opt-${ph.id}-${oi}`;
        optLabel.textContent = t('snippetEditor.optionNumber', { n: String(oi + 1) });
        const optInput = optRow.createEl('input', { type: 'text' });
        optInput.id = `rp-opt-${ph.id}-${oi}`;
        optInput.value = opt;
        optInput.placeholder = t('snippetEditor.optionNumber', { n: String(oi + 1) });
        on(optInput, 'input', () => {
          if (ph.options) ph.options[oi] = optInput.value;
          onChange();
        });
        const removeOptBtn = optRow.createEl('button', { text: '×' });
        removeOptBtn.setAttribute('type', 'button');
        removeOptBtn.setAttribute('aria-label', t('snippetEditor.removeOptionAria', { label: opt || t('snippetEditor.optionNumber', { n: String(oi + 1) }) }));
        on(removeOptBtn, 'click', () => {
          ph.options?.splice(oi, 1);
          renderOptionRows();
          onChange();
        });
      });
    };
    renderOptionRows();

    const addOptionBtn = optionsSec.createEl('button', { text: t('snippetEditor.addOptionBtn') });
    addOptionBtn.setAttribute('type', 'button');
    on(addOptionBtn, 'click', () => {
      if (!ph.options) ph.options = [];
      ph.options.push('');
      renderOptionRows();
      onChange();
    });

    // Phase 52 D-02/D-05: separator label rendered for all choice placeholders
    if (ph.type === 'choice') {
      const sepSec = expanded.createDiv({ cls: 'rp-snippet-form-section rp-stack' });
      const sepLabel = sepSec.createEl('label');
      sepLabel.textContent = t('snippetChip.separator');
      sepLabel.htmlFor = `rp-ph-sep-${ph.id}`;
      const sepInput = sepSec.createEl('input', { type: 'text' });
      sepInput.id = `rp-ph-sep-${ph.id}`;
      sepInput.value = ph.separator ?? ', ';
      sepInput.placeholder = ', ';
      on(sepInput, 'input', () => {
        ph.separator = sepInput.value;
        onChange();
      });
    }
  }

  // Initial placeholder list render
  renderPlaceholderList();

  return {
    destroy(): void {
      for (const { el, type, handler } of listeners) {
        el.removeEventListener(type, handler);
      }
      listeners.length = 0;
      container.empty();
    },
  };
}

// --- Orphan badge refresh --------------------------------------------------

function refreshOrphanBadges(draft: EditableTemplateSnippet, container: HTMLElement, t: Translator = defaultT): void {
  container.querySelectorAll('.rp-placeholder-orphan-badge').forEach(el => el.remove());
  const activeIds = new Set(draft.placeholders.map(p => p.id));
  const missingIds = new Set<string>();
  for (const segment of tokenizeMdTemplate(draft.template)) {
    if (segment.kind === 'placeholder' && !activeIds.has(segment.id)) {
      missingIds.add(segment.id);
    }
  }
  for (const id of missingIds) {
    const badge = container.createDiv({ cls: 'rp-placeholder-orphan-badge' });
    badge.setAttribute('role', 'alert');
    badge.textContent = t('snippetEditor.orphanBadge', { id });
  }
}
