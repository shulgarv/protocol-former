import type { Translator } from '../i18n';
import { createButton, createTextarea, growAutoTextarea } from '../utils/dom-helpers';
import { attachTextExpansion } from '../expansion/textarea';
import { normalizeUiScale } from '../utils/ui-scale';

interface DraftLine { text: string }
const DRAG_TYPE = 'application/x-radiprotocol-conclusion-line';
let nextDraftId = 0;

function growDraftTextarea(textarea: HTMLTextAreaElement): void {
  growAutoTextarea(textarea);
  // scrollHeight excludes borders, while these fields use border-box sizing.
  const borders = textarea.offsetHeight - textarea.clientHeight;
  textarea.setCssProps({ height: `${textarea.scrollHeight + borders}px` });
}

const GROW_DELAY_MS = 0;

/** Session-local editor. Successful writes acknowledge a snapshot, never clear the draft. */
export class RunnerConclusionDraft {
  private readonly root: HTMLElement;
  private readonly list: HTMLElement;
  private readonly input: HTMLTextAreaElement;
  private readonly insert: HTMLButtonElement;
  private readonly dragId = String(++nextDraftId);
  private nextLabelId = 0;
  private lines: DraftLine[] = [];
  private readonly rows: HTMLElement[] = [];
  private dragged: { index: number; row: HTMLElement } | null = null;
  private indicator: { row: HTMLElement; cls: string } | null = null;
  private insertedText = '';
  private busy = false;
  private destroyed = false;
  private growScheduled = false;
  private growTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    private readonly t: Translator,
    onInsert: () => void,
    private readonly onChange: () => void = () => {},
    initialScale?: number,
  ) {
    this.root = container.createDiv({ cls: 'rp-runner-draft' });
    this.list = this.root.createDiv({ cls: 'rp-runner-draft-list' });
    this.root.addEventListener('dragover', event => {
      if (!event.defaultPrevented) this.dragOver(event, () => this.getEdgeSlot(event.clientY));
    });
    this.root.addEventListener('dragleave', event => {
      if (!this.root.contains(event.relatedTarget as Node | null)) this.clearIndicator();
    });
    this.root.addEventListener('drop', event => {
      if (!event.defaultPrevented) this.drop(event, () => this.getEdgeSlot(event.clientY));
      // Never let a native textarea drop import foreign/plain text.
      event.preventDefault();
    });
    this.input = createTextarea(this.root, {
      cls: 'rp-runner-draft-input', placeholder: t('runnerDraft.inputPlaceholder'),
      attr: { rows: '1' },
    });
    attachTextExpansion(this.input);
    this.labelControl(this.root, this.input, 'runnerDraft.inputLabel');
    this.input.addEventListener('input', () => {
      growDraftTextarea(this.input);
      this.changed();
    });
    this.input.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      event.preventDefault();
      if (this.destroyed) return;
      const added = this.input.value.split(/\r?\n/).filter(text => text.trim());
      if (!added.length) return;
      this.lines.push(...added.map(text => ({ text })));
      this.input.value = '';
      growDraftTextarea(this.input);
      this.renderLines();
      this.changed();
    });
    this.insert = createButton(this.root, { cls: 'rp-runner-draft-insert', text: t('runnerDraft.insert'), attr: { type: 'button' } });
    this.insert.addEventListener('click', () => {
      if (!this.destroyed && !this.busy && this.getText().trim()) onInsert();
    });
    this.updateScale(initialScale);
    this.refresh();
    if (typeof ResizeObserver !== 'undefined') {
      let previousWidth = -1;
      this.resizeObserver = new ResizeObserver(entries => {
        const width = entries[0]?.contentRect.width;
        if (this.destroyed || width === undefined || width === previousWidth) return;
        previousWidth = width;
        this.growFields();
      });
      this.resizeObserver.observe(this.root);
    }
  }

  getText(): string {
    return [...this.lines.map(line => line.text), this.input.value]
      .filter(text => text.trim()).join('\n');
  }

  updateScale(value: number | undefined): void {
    if (this.destroyed) return;
    this.root.setCssProps({ '--rp-draft-scale': String(normalizeUiScale(value) / 100) });
    this.growFields();
    this.scheduleGrow();
  }

  /** Public focus target for the runner keymap (C). */
  focusInput(): void {
    if (this.destroyed) return;
    this.input.focus();
  }

  /**
   * Seed the draft from the protocol's preconfigured items at session start.
   *
   * The preset is a starting template, not unsaved user work: it becomes the
   * insertion baseline, so closing a session with an untouched preset does not
   * prompt about discarding a draft and completion auto-close is not blocked.
   * Any user edit after seeding makes the draft uninserted again. Never clobber
   * text the user managed to type before the protocol finished loading.
   */
  setPresetLines(lines: readonly string[]): void {
    if (this.destroyed) return;
    if (this.lines.length > 0 || this.input.value.trim() !== '') return;
    const seeded = lines
      .map(text => text.trim())
      .filter(text => text.length > 0);
    if (seeded.length === 0) return;
    this.lines = seeded.map(text => ({ text }));
    this.renderLines();
    this.insertedText = this.getText();
    this.changed();
  }

  hasUninsertedText(): boolean {
    const text = this.getText();
    return Boolean(text.trim()) && text !== this.insertedText;
  }

  markInserted(text: string): void {
    this.insertedText = text;
    this.changed();
  }

  setBusy(busy: boolean): void {
    this.busy = busy;
    this.refresh();
  }

  destroy(): void {
    this.destroyed = true;
    this.endDrag();
    this.clearGrowTimer();
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.root.remove();
  }

  private refresh(): void {
    this.insert.disabled = this.destroyed || this.busy || !this.getText().trim();
  }

  private changed(): void {
    if (this.destroyed) return;
    this.refresh();
    this.scheduleGrow();
    this.onChange();
  }

  /**
   * Re-measure every field on the next task, after the DOM rebuilt and the
   * scroll container's gutter settled.
   *
   * A measurement taken inside the rebuild loop is unreliable: the editor is
   * laid out before its delete button exists (so it measures ~one control
   * wider), and the container's scrollbar appears only once all rows are in
   * place. Either way wrapped text re-flows into more lines than the recorded
   * height shows, which clipped long lines until an unrelated width change
   * re-measured them. The same deferred pattern guards the host's answer
   * textareas.
   */
  private scheduleGrow(): void {
    if (this.destroyed || this.growScheduled) return;
    this.growScheduled = true;
    this.growTimer = globalThis.setTimeout(() => {
      this.growScheduled = false;
      this.growTimer = null;
      if (this.destroyed) return;
      this.growFields();
    }, GROW_DELAY_MS);
  }

  private growFields(): void {
    growDraftTextarea(this.input);
    this.list.querySelectorAll<HTMLTextAreaElement>('textarea').forEach(editor => growDraftTextarea(editor));
  }

  private clearGrowTimer(): void {
    if (this.growTimer === null) return;
    globalThis.clearTimeout(this.growTimer);
    this.growTimer = null;
    this.growScheduled = false;
  }

  private move(from: number, target: number): void {
    if (from === target) return;
    const [line] = this.lines.splice(from, 1);
    if (!line) return;
    this.lines.splice(target, 0, line);
    this.renderLines();
    this.changed();
  }

  private get dragType(): string {
    // DataTransfer data cannot be read in dragover. A per-instance MIME type
    // means another open draft cannot show a cue for a drop it would reject.
    return `${DRAG_TYPE}-${this.dragId}`;
  }

  private endDrag(): void {
    this.clearIndicator();
    if (!this.dragged) return;
    this.dragged.row.removeClass('is-drag-source');
    this.dragged = null;
    this.root.removeClass('is-dragging');
  }

  private clearIndicator(): void {
    this.indicator?.row.removeClass(this.indicator.cls);
    this.indicator = null;
  }

  private showIndicator(slot: number, sourceIndex: number): void {
    if (slot === sourceIndex || slot === sourceIndex + 1) {
      this.clearIndicator();
      return;
    }
    // A row's bottom and the next row's top are the same insertion boundary.
    const row = this.rows[slot] ?? this.rows[slot - 1]!;
    const cls = slot === this.rows.length ? 'is-drop-after' : 'is-drop-before';
    if (this.indicator?.row === row && this.indicator.cls === cls) return;
    this.clearIndicator();
    row.addClass(cls);
    this.indicator = { row, cls };
  }

  private getEdgeSlot(y: number): number | undefined {
    const { top, bottom } = this.list.getBoundingClientRect();
    // The draft can autoscroll while dragging. The area beyond the list
    // (including the pending input) still targets the nearest end slot.
    return y >= bottom ? this.rows.length : y <= top ? 0 : undefined;
  }

  private dragOver(event: DragEvent, getSlot: () => number | undefined): void {
    if (!this.dragged || !event.dataTransfer?.types.includes(this.dragType)) return;
    const slot = getSlot();
    if (slot === undefined) {
      this.clearIndicator();
      return;
    }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
    this.showIndicator(slot, this.dragged.index);
  }

  private drop(event: DragEvent, getSlot: () => number | undefined): void {
    if (!this.dragged || event.dataTransfer?.getData(this.dragType) !== this.dragId) return;
    const slot = getSlot();
    if (slot === undefined) return;
    event.preventDefault();
    const { index: from } = this.dragged;
    this.endDrag();
    this.move(from, slot > from ? slot - 1 : slot);
  }

  private labelControl(parent: HTMLElement, control: HTMLElement, key: string): void {
    const id = `rp-runner-draft-${this.dragId}-label-${++this.nextLabelId}`;
    parent.createEl('span', { cls: 'rp-sr-only', text: this.t(key), attr: { id } });
    // Obsidian turns aria-label into a tooltip; labelledby keeps the accessible
    // name without introducing hover noise on fields or icon-only controls.
    control.setAttribute('aria-labelledby', id);
  }

  private renderLines(): void {
    this.endDrag();
    this.list.empty();
    this.rows.length = 0;
    this.lines.forEach((line, index) => {
      const row = this.list.createDiv({ cls: 'rp-runner-draft-row' });
      this.rows.push(row);
      const handle = createButton(row, { cls: 'rp-runner-draft-drag', text: '⠿', attr: { type: 'button', draggable: 'true' } });
      this.labelControl(row, handle, 'runnerDraft.dragLine');
      handle.addEventListener('dragstart', event => {
        if (!event.dataTransfer || this.destroyed) return;
        this.endDrag();
        this.dragged = { index, row };
        this.root.addClass('is-dragging');
        row.addClass('is-drag-source');
        event.dataTransfer.setData(this.dragType, this.dragId);
        event.dataTransfer.effectAllowed = 'move';
      });
      handle.addEventListener('dragend', () => { this.endDrag(); });
      const getInsertionSlot = (y: number): number => {
        const { top, height } = row.getBoundingClientRect();
        return index + (y < top + height / 2 ? 0 : 1);
      };
      row.addEventListener('dragover', event => this.dragOver(event, () => getInsertionSlot(event.clientY)));
      row.addEventListener('drop', event => this.drop(event, () => getInsertionSlot(event.clientY)));
      const editor = createTextarea(row, { cls: 'rp-runner-draft-line', attr: { rows: '1' } });
      attachTextExpansion(editor);
      this.labelControl(row, editor, 'runnerDraft.editLine');
      editor.value = line.text;
      const preview = row.createEl('span', { cls: 'rp-runner-draft-preview', attr: { 'aria-hidden': 'true' } });
      const updatePreview = () => preview.setText(line.text.replace(/\r\n?|\n/g, ' '));
      updatePreview();
      editor.addEventListener('input', () => {
        line.text = editor.value;
        updatePreview();
        growDraftTextarea(editor);
        this.changed();
      });
      const remove = createButton(row, { cls: 'rp-runner-draft-delete', text: '×', attr: { type: 'button' } });
      this.labelControl(row, remove, 'runnerDraft.deleteLine');
      remove.addEventListener('click', () => {
        this.lines = this.lines.filter(candidate => candidate !== line);
        this.renderLines();
        this.input.focus();
        this.changed();
      });
      // Measure only once the row is complete: the editor's grid column is
      // `minmax(0, 1fr)`, so without the trailing delete button it reads one
      // control wider and stores a height that clips the wrapped last line.
      growDraftTextarea(editor);
    });
  }
}
