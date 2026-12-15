import { setIcon } from 'obsidian';
import { EditorState, StateField } from '@codemirror/state';
import { Decoration, type DecorationSet, EditorView, keymap, placeholder, WidgetType } from '@codemirror/view';
import { historyKeymap, redo, redoDepth, standardKeymap, undo, undoDepth } from '@codemirror/commands';
import type { MdTemplateSnippet, SnippetPlaceholder } from '../snippets/snippet-model';
import type { Translator } from '../i18n';
import { SnippetFillForm } from './snippet-fill-in-modal';
import {
  authoringHistory, choiceLines, definitions, fieldCaption, fieldSelection, fieldTransaction,
  readTemplate, type FieldRange,
} from './snippet-authoring';

export interface ChipEditorHandle {
  destroy(): void;
  dismiss(): boolean;
  canSave(): boolean;
}

type Kind = SnippetPlaceholder['type'];

class FieldWidget extends WidgetType {
  constructor(private range: FieldRange, private open: (range: FieldRange) => void) { super(); }

  eq(other: FieldWidget): boolean {
    return this.range.from === other.range.from && this.range.to === other.range.to
      && this.range.field === other.range.field;
  }

  toDOM(view: EditorView): HTMLElement {
    const field = this.range.field!;
    const chip = view.dom.ownerDocument.createElement('button');
    chip.type = 'button';
    chip.className = 'rp-inline-field';
    chip.dataset.kind = field.type;
    chip.setAttribute('aria-label', field.label);
    chip.createSpan({ text: fieldCaption(field) });
    setIcon(chip.createSpan(), field.type === 'choice' ? 'chevron-down' : 'pencil');
    chip.addEventListener('mousedown', event => event.preventDefault());
    chip.addEventListener('click', () => this.open(this.range));
    return chip;
  }
}

/** CodeMirror owns selection, composition, clipboard and undo. Only the saved
 * Markdown sees the underlying tokens; each occurrence is one atomic widget. */
export function mountChipEditor(
  container: HTMLElement, draft: MdTemplateSnippet, onChange: () => void,
  { root, t }: { root: HTMLElement; t: Translator },
): ChipEditorHandle {
  const win = root.ownerDocument.defaultView!;
  const paper = container.createDiv({ cls: 'rp-template-paper' });
  const toolbar = container.createDiv({ cls: 'rp-template-tools' });
  const warning = container.createDiv({ cls: 'rp-template-warning', attr: { role: 'alert' } });
  let popup: HTMLElement | null = null;
  let editing = false;
  let rehearsal: SnippetFillForm | null = null;
  let frame = 0;
  let valid = true;

  function button(parent: HTMLElement, label: string, icon: string, action: () => void, iconOnly = false) {
    const btn = parent.createEl('button', { type: 'button', cls: 'clickable-icon' });
    setIcon(btn.createSpan(), icon);
    if (iconOnly) btn.setAttribute('aria-label', label);
    else btn.createSpan({ text: label });
    btn.addEventListener('click', action);
    return btn;
  }

  const add = button(toolbar, t('snippetEditor.addPlaceholder'), 'plus', () => showTools(true));
  const back = button(toolbar, t('snippetEditor.undo'), 'undo-2', () => { undo(view); view.focus(); }, true);
  const forward = button(toolbar, t('snippetEditor.redo'), 'redo-2', () => { redo(view); view.focus(); }, true);
  const hint = toolbar.createSpan({ cls: 'rp-field-hint', text: t('snippetEditor.hint') });
  const preview = button(toolbar, t('snippetEditor.preview'), 'eye', showPreview);

  function buildWidgets(state: EditorState) {
    return Decoration.set(readTemplate(state).ranges.filter(range => range.field).map(range =>
      Decoration.replace({ widget: new FieldWidget(range, editField) }).range(range.from, range.to)));
  }
  const widgets = StateField.define<DecorationSet>({
    create: buildWidgets,
    update: (previous, tr) => tr.docChanged || tr.startState.field(definitions) !== tr.state.field(definitions)
      ? buildWidgets(tr.state) : previous,
    provide: field => [EditorView.decorations.from(field), EditorView.atomicRanges.of(v => v.state.field(field))],
  });
  const view = new EditorView({
    parent: paper,
    state: EditorState.create({
      doc: draft.template,
      extensions: [
        authoringHistory(draft.placeholders), widgets,
        EditorView.lineWrapping, placeholder(t('snippetEditor.templatePlaceholder')),
        EditorView.contentAttributes.of({ 'aria-label': t('snippetEditor.template'), spellcheck: 'false' }),
        EditorState.readOnly.of(!!draft.validationError), EditorView.editable.of(!draft.validationError),
        keymap.of([{ key: 'Mod-z', run: undo, shift: redo, preventDefault: true }, ...historyKeymap, ...standardKeymap]),
        EditorView.updateListener.of(update => {
          const changed = update.docChanged || update.startState.field(definitions) !== update.state.field(definitions);
          if (changed) {
            sync(update.state);
            onChange();
          }
          if (changed || update.selectionSet) {
            win.cancelAnimationFrame(frame);
            frame = win.requestAnimationFrame(() => showTools(false));
          }
        }),
      ],
    }),
  });
  sync(view.state);

  function sync(state: EditorState) {
    const { template, ranges, placeholders } = readTemplate(state);
    draft.template = template;
    draft.placeholders = placeholders;
    valid = !draft.validationError && !ranges.some(range => !range.field);
    warning.setText(valid || draft.validationError ? '' : t('snippetEditor.orphanBadge'));
    hint.hidden = placeholders.length > 0 || !template.trim();
    back.disabled = undoDepth(state) === 0;
    forward.disabled = redoDepth(state) === 0;
    preview.disabled = !valid;
  }

  function clearPopup() {
    popup?.remove();
    popup = null;
    if (editing) {
      for (const child of Array.from(root.children)) (child as HTMLElement).inert = false;
      editing = false;
    }
  }

  function dismiss(): boolean {
    if (!popup && !rehearsal) return false;
    if (rehearsal) {
      rehearsal.destroy();
      rehearsal = null;
      root.removeClass('rp-rehearsing');
    }
    clearPopup();
    view.focus();
    return true;
  }

  function place(el: HTMLElement, range: FieldRange) {
    const bounds = root.getBoundingClientRect();
    const anchor = view.coordsAtPos(range.from, 1) ?? paper.getBoundingClientRect();
    const rightEdge = Math.max(0, bounds.width - el.offsetWidth);
    let left = Math.max(0, Math.min(anchor.left - bounds.left, rightEdge));
    const above = anchor.top - bounds.top - el.offsetHeight - 8;
    const below = anchor.bottom - bounds.top + 8;
    const bottomEdge = Math.max(0, bounds.height - el.offsetHeight);
    const top = above >= 0 ? above : Math.max(0, Math.min(below, bottomEdge));
    // When the settings don't fit vertically, keep the selected words visible.
    if (above < 0 && below > bottomEdge) {
      const end = view.coordsAtPos(range.to, -1) ?? anchor;
      if (end.right - bounds.left + 12 < rightEdge) left = rightEdge;
      else if (anchor.left - bounds.left > el.offsetWidth + 12) left = 0;
    }
    el.setCssProps({ top: `${top}px`, left: `${left}px` });
  }

  function showTools(explicit: boolean) {
    if (editing || rehearsal || draft.validationError) return;
    clearPopup();
    const range = fieldSelection(view.state);
    add.disabled = !range;
    if (!range || (!explicit && (!view.hasFocus || range.from === range.to))) return;
    popup = root.createDiv({ cls: 'rp-field-popover rp-field-tools' });
    const text = button(popup, t('snippetEditor.shortText'), 'pencil', () => editField(range, 'free-text'));
    button(popup, t('snippetEditor.placeholderTypeChoice'), 'list', () => editField(range, 'choice'));
    place(popup, range);
    if (explicit) text.focus();
  }

  function editField(range: FieldRange, kind: Kind = 'free-text') {
    if (draft.validationError) return;
    win.cancelAnimationFrame(frame);
    clearPopup();
    editing = true;
    for (const child of Array.from(root.children)) (child as HTMLElement).inert = true;
    const form = popup = root.createDiv({ cls: 'rp-field-popover rp-field-settings', attr: { role: 'group', 'aria-label': t('snippetEditor.placeholderLabel') } });
    const field = range.field;
    let type = field?.type ?? kind;
    const types = form.createDiv({ cls: 'rp-field-types' });
    const free = button(types, t('snippetEditor.shortText'), 'pencil', () => switchType('free-text'));
    const choice = button(types, t('snippetEditor.placeholderTypeChoice'), 'list', () => switchType('choice'));
    button(types, t('snippetEditor.close'), 'x', dismiss, true);
    const name = form.createEl('label', { text: t('snippetEditor.placeholderLabel') }).createEl('input', { type: 'text' });
    name.placeholder = t('snippetEditor.placeholderLabelPlaceholder');
    name.value = field?.label ?? '';
    const choices = form.createDiv({ cls: 'rp-field-choices' });
    const options = choices.createEl('label', { text: t('snippetEditor.optionsLabel') }).createEl('textarea', { attr: { rows: 4 } });
    options.value = field ? (field.options ?? []).join('\n') : view.state.sliceDoc(range.from, range.to);
    const settings = form.createDiv({ cls: 'rp-field-details' });
    const separatorRow = settings.createEl('label', { text: t('snippetChip.separator') });
    const separator = separatorRow.createEl('input', { type: 'text' });
    separator.value = field?.separator ?? ', ';
    let order: HTMLSelectElement | undefined;
    if (field && draft.placeholders.length > 1) {
      order = settings.createEl('label', { text: t('snippetEditor.position') }).createEl('select');
      draft.placeholders.forEach((item, i) => {
        const option = order!.createEl('option', { text: String(i + 1) });
        option.selected = field === item;
      });
    }
    const actions = form.createDiv({ cls: 'rp-field-actions' });
    function replace(insert: string) {
      clearPopup();
      view.dispatch({ changes: { from: range.from, to: range.to, insert }, selection: { anchor: range.from + insert.length } });
      view.focus();
    }
    if (field) {
      button(actions, t('snippetEditor.asText'), 'unlink', () => replace(fieldCaption(field)));
      button(actions, t('snippetEditor.removePlaceholderAria', { label: field.label }), 'trash-2', () => replace(''), true);
    } else button(actions, t('snippetEditor.cancel'), 'x', dismiss);
    const done = actions.createEl('button', { cls: 'mod-cta', type: 'button', text: t('snippetEditor.done') });
    function validate() {
      done.disabled = !name.value.trim() || (type === 'choice' && !choiceLines(options.value).length);
    }
    function switchType(next: Kind) {
      type = next;
      free.setAttribute('aria-pressed', String(type === 'free-text'));
      choice.setAttribute('aria-pressed', String(type === 'choice'));
      choices.hidden = type !== 'choice';
      separatorRow.hidden = choices.hidden;
      validate();
      place(form, range);
    }
    form.addEventListener('input', validate);
    form.addEventListener('keydown', event => {
      if (event.isComposing || event.key !== 'Enter') return;
      if (event.target === options && !event.ctrlKey && !event.metaKey) return;
      if (event.target !== name && event.target !== options && event.target !== separator) return;
      event.preventDefault();
      if (event.target === name && type === 'choice' && !event.ctrlKey && !event.metaKey) {
        options.focus();
        if (options.value && !options.value.endsWith('\n')) options.value += '\n';
        options.setSelectionRange(options.value.length, options.value.length);
      } else done.click();
    });
    done.addEventListener('click', () => {
      const spec = fieldTransaction(view.state, range, {
        label: name.value.trim(), type,
        ...(type === 'choice' ? { options: choiceLines(options.value), separator: separator.value || undefined } : {}),
      }, order?.selectedIndex);
      clearPopup();
      view.dispatch(spec);
      view.focus();
    });
    switchType(type);
    name.focus();
    name.select();
  }

  function showPreview() {
    if (!valid || editing) return;
    clearPopup();
    root.addClass('rp-rehearsing');
    popup = root.createDiv({ cls: 'rp-template-rehearsal' });
    const controls = popup.createDiv({ cls: 'rp-template-tools' });
    const leave = button(controls, t('snippetEditor.back'), 'arrow-left', dismiss);
    button(controls, t('snippetEditor.reset'), 'rotate-ccw', mount);
    const body = popup.createDiv();
    function mount() {
      rehearsal?.destroy();
      rehearsal = new SnippetFillForm(body, draft, t);
      rehearsal.mount(leave);
      if (!draft.placeholders.length) leave.focus();
    }
    mount();
  }

  function outside(event: Event) {
    if (!editing && !rehearsal && popup && !popup.contains(event.target as Node)) clearPopup();
  }
  root.addEventListener('pointerdown', outside);
  root.addEventListener('scroll', outside, true);
  return {
    dismiss,
    canSave: () => valid && !editing && !rehearsal,
    destroy() {
      win.cancelAnimationFrame(frame);
      root.removeEventListener('pointerdown', outside);
      root.removeEventListener('scroll', outside, true);
      rehearsal?.destroy();
      clearPopup();
      view.destroy();
      container.empty();
    },
  };
}
