import type { Translator } from '../i18n';
import { createButton, createTextarea, growAutoTextarea } from '../utils/dom-helpers';
import { attachTextExpansion } from '../expansion/textarea';
import { normalizeUiScale } from '../utils/ui-scale';
import { formatConclusion, type ConclusionBlock } from '../protocol/conclusion-blocks';
import { createBlockHeading } from './conclusion-block-heading';
import { keyLabel, shortcutLabels } from './shortcut-reference';
import { chord, draftActions, shortcutKeys, type ShortcutOverrides } from '../runner/shortcuts';

interface Block extends ConclusionBlock { pending: string; folded?: boolean }
interface BlockView {
  block: Block;
  section: HTMLElement;
  title: HTMLInputElement;
  list: HTMLElement;
  rows: HTMLElement[];
  input: HTMLTextAreaElement;
  remove: HTMLButtonElement | null;
}
const DRAG_TYPE = 'application/x-radiprotocol-conclusion-line';
let nextDraftId = 0;

function growDraftTextarea(textarea: HTMLTextAreaElement): void {
  growAutoTextarea(textarea);
  const borders = textarea.offsetHeight - textarea.clientHeight;
  textarea.setCssProps({ height: `${textarea.scrollHeight + borders}px` });
}

/** Session-local editor. Successful writes acknowledge a snapshot, never clear the draft. */
export class RunnerConclusionDraft {
  private readonly root: HTMLElement;
  private readonly sections: HTMLElement;
  private readonly insert: HTMLButtonElement;
  private readonly dragId = String(++nextDraftId);
  private nextLabelId = 0;
  private blocks: Block[] = [{ title: '', items: [], pending: '' }];
  private views: BlockView[] = [];
  private dragged: { view: BlockView; index: number; row: HTMLElement } | null = null;
  private indicator: { row: HTMLElement; cls: string } | null = null;
  private insertedText = '';
  private initialized = false;
  private busy = false;
  private destroyed = false;
  private growTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private resizeObserver: ResizeObserver | null = null;

  constructor(
    container: HTMLElement,
    private readonly t: Translator,
    onInsert: () => void,
    private readonly onChange: () => void = () => {},
    initialScale?: number,
    private readonly getShortcuts?: () => ShortcutOverrides | undefined,
  ) {
    this.root = container.createDiv({ cls: 'rp-runner-draft' });
    this.sections = this.root.createDiv({ cls: 'rp-draft-sections' });
    this.sections.addEventListener('keydown', event => {
      if (this.destroyed || event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
      const key = chord(event);
      const overrides = this.getShortcuts?.();
      const action = draftActions.find(id => shortcutKeys(id, overrides).includes(key));
      if (!action) return;
      const index = this.views.findIndex(view => view.section.contains(event.target as Node));
      if (index < 0) return;
      event.preventDefault();
      event.stopPropagation();
      if (action === 'add-block') {
        if (!event.repeat) this.addBlock();
        return;
      }
      const view = this.views[index]!;
      if (action === 'move-up' || action === 'move-down') {
        if (event.repeat) return;
        const line = view.rows.findIndex(row => row.contains(event.target as Node));
        if (line >= 0) this.moveByKey(index, line, action === 'move-up' ? -1 : 1);
        return;
      }
      const delta = action.startsWith('previous') ? -1 : 1;
      if (action.endsWith('line') && !view.block.folded) {
        const fields = [view.title, ...view.list.querySelectorAll<HTMLTextAreaElement>('textarea'), view.input];
        const current = fields.findIndex(field => field === event.target);
        const next = fields[current + delta];
        if (next) { next.focus(); return; }
      }
      const target = this.views[index + delta];
      if (!target) return;
      if (target.block.folded) target.section.querySelector<HTMLButtonElement>('.rp-draft-fold')?.click();
      if (delta < 0 && action === 'previous-line') target.input.focus();
      else (target.list.querySelector('textarea') ?? target.input).focus();
    });
    this.root.addEventListener('dragover', event => {
      if (!event.defaultPrevented) this.edgeDrop(event, false);
    });
    this.root.addEventListener('dragleave', event => {
      if (!this.root.contains(event.relatedTarget as Node | null)) this.clearIndicator();
    });
    this.root.addEventListener('drop', event => {
      if (!event.defaultPrevented) this.edgeDrop(event, true);
      // Never let a native textarea drop import foreign/plain text.
      event.preventDefault();
    });
    const add = createButton(this.root, { cls: 'rp-draft-add-block', text: t('runnerDraft.addBlock'), attr: { type: 'button' } });
    add.addEventListener('click', () => this.addBlock());
    add.addEventListener('mouseenter', () => { add.title = keyLabel(shortcutKeys('add-block', this.getShortcuts?.())); });
    this.insert = createButton(this.root, { cls: 'rp-runner-draft-insert', text: t('runnerDraft.insert'), attr: { type: 'button' } });
    this.insert.addEventListener('click', () => {
      if (!this.destroyed && !this.busy && this.getText().trim()) onInsert();
    });
    this.renderBlocks();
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
    return formatConclusion(this.blocks.map(b => ({ title: b.title, items: [...b.items, b.pending] })));
  }

  updateScale(value: number | undefined): void {
    if (this.destroyed) return;
    this.root.setCssProps({ '--rp-draft-scale': String(normalizeUiScale(value) / 100) });
    this.growFields();
    this.scheduleGrow();
  }

  focusInput(): void {
    if (this.destroyed) return;
    const open = this.views.find(view => !view.block.folded);
    if (open) { open.input.focus(); return; }
    this.blocks[0]!.folded = false;
    this.renderBlocks();
    this.refresh();
    this.scheduleGrow();
    this.views[0]?.input.focus();
  }

  setPresetLines(lines: readonly string[]): void {
    this.setPresetBlocks([{ title: '', items: [...lines] }]);
  }

  /** A preset is not unsaved work. Never overwrite edits made during bootstrap. */
  setPresetBlocks(blocks: readonly ConclusionBlock[]): void {
    if (this.destroyed || this.initialized || !blocks.length) return;
    const seeded = blocks.map(b => ({ title: b.title.trim(), items: b.items.map(s => s.trim()).filter(Boolean), pending: '' }));
    if (seeded.length === 1 && !seeded[0]!.title && !seeded[0]!.items.length) return;
    this.blocks = seeded;
    this.renderBlocks();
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
    if (this.growTimer !== null) globalThis.clearTimeout(this.growTimer);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.root.remove();
  }

  private refresh(): void {
    this.insert.disabled = this.destroyed || this.busy || !this.getText().trim();
    for (const { block, remove } of this.views) {
      if (remove) remove.disabled = Boolean(block.items.length || block.pending.trim());
    }
  }

  private changed(): void {
    if (this.destroyed) return;
    this.initialized = true;
    this.refresh();
    this.scheduleGrow();
    this.onChange();
  }

  // Re-measure after all rows and the scroll container's gutter have settled.
  private scheduleGrow(): void {
    if (this.destroyed || this.growTimer !== null) return;
    this.growTimer = globalThis.setTimeout(() => {
      this.growTimer = null;
      if (!this.destroyed) this.growFields();
    }, 0);
  }

  private growFields(): void {
    this.sections.querySelectorAll<HTMLTextAreaElement>('textarea').forEach(growDraftTextarea);
  }

  private addBlock(): void {
    if (this.destroyed) return;
    this.blocks.push({ title: '', items: [], pending: '' });
    this.renderBlocks(this.blocks.length - 1);
    this.changed();
  }

  private renderBlocks(focus?: number): void {
    this.endDrag();
    this.sections.empty();
    this.views = this.blocks.map((block, index) => {
      const section = this.sections.createDiv({ cls: 'rp-draft-section' });
      const heading = createBlockHeading(section, this.t, block.title, index, this.blocks.length,
        () => { block.title = heading.input.value; this.changed(); }, target => {
          this.blocks.splice(index, 1);
          if (target !== null) this.blocks.splice(target, 0, block);
          this.renderBlocks(target ?? 0);
          this.changed();
        });
      if (this.blocks.length > 1) {
        const fold = createButton(section, { cls: 'rp-draft-fold', text: '⌄',
          attr: { type: 'button', 'aria-label': this.t('runnerDraft.toggleBlock') } });
        heading.head.prepend(fold);
        const update = () => {
          section.toggleClass('rp-draft-folded', block.folded === true);
          fold.setAttribute('aria-expanded', String(!block.folded));
        };
        fold.addEventListener('click', () => { block.folded = !block.folded; update(); this.scheduleGrow(); });
        update();
      } else block.folded = false;
      const list = section.createDiv({ cls: 'rp-runner-draft-list' });
      const input = createTextarea(section, {
        cls: 'rp-runner-draft-input', placeholder: this.t('runnerDraft.inputPlaceholder'), attr: { rows: '1' },
      });
      input.value = block.pending;
      const view: BlockView = { block, section, title: heading.input, list, rows: [], input, remove: heading.remove };
      attachTextExpansion(input);
      this.labelControl(section, input, 'runnerDraft.inputLabel');
      input.addEventListener('input', () => {
        block.pending = input.value;
        growDraftTextarea(input);
        this.changed();
      });
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
        event.preventDefault();
        if (this.destroyed) return;
        const added = input.value.split(/\r?\n/).filter(text => text.trim());
        if (!added.length) return;
        block.items.push(...added);
        block.pending = input.value = '';
        growDraftTextarea(input);
        this.renderLines(view);
        this.changed();
      });
      this.renderLines(view);
      if (focus === index) heading.input.focus();
      return view;
    });
  }

  private get dragType(): string { return `${DRAG_TYPE}-${this.dragId}`; }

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

  private edgeDrop(event: DragEvent, drop: boolean): void {
    if (!this.dragged) return;
    const view = this.views.find(v => v.input.contains(event.target as Node) || v.list.parentElement?.contains(event.target as Node))
      ?? (event.clientY <= this.views[0]!.list.getBoundingClientRect().top ? this.views[0] : this.views[this.views.length - 1]);
    if (!view) return;
    const { top, bottom } = view.list.getBoundingClientRect();
    if (event.clientY >= bottom || !view.rows.length) this.atSlot(event, view, view.rows.length, drop);
    else if (event.clientY <= top) this.atSlot(event, view, 0, drop);
    else this.clearIndicator();
  }

  private atSlot(event: DragEvent, view: BlockView, slot: number, drop: boolean): void {
    const source = this.dragged;
    if (!source || !event.dataTransfer?.types.includes(this.dragType)) return;
    if (drop && event.dataTransfer.getData(this.dragType) !== this.dragId) return;
    event.preventDefault();
    const same = view === source.view;
    const target = same && slot > source.index ? slot - 1 : slot;
    if (drop) this.endDrag();
    if (same && target === source.index) { this.clearIndicator(); return; }
    if (drop) {
      this.moveLine(source.view, source.index, view, target);
      return;
    }
    event.dataTransfer.dropEffect = 'move';
    const row = view.rows[slot] ?? view.rows[slot - 1] ?? view.input;
    const cls = slot === view.rows.length ? 'is-drop-after' : 'is-drop-before';
    if (this.indicator?.row === row && this.indicator.cls === cls) return;
    this.clearIndicator();
    row.addClass(cls);
    this.indicator = { row, cls };
  }

  private moveByKey(index: number, line: number, delta: -1 | 1): void {
    const source = this.views[index]!;
    const next = line + delta;
    const target = next < 0 || next >= source.rows.length ? this.views[index + delta] : source;
    if (!target) return;
    const slot = target === source ? next : delta < 0 ? target.rows.length : 0;
    const field = source.rows[line]!.querySelector('textarea')!;
    const { selectionStart, selectionEnd, selectionDirection } = field;
    if (target.block.folded) target.section.querySelector<HTMLButtonElement>('.rp-draft-fold')?.click();
    this.moveLine(source, line, target, slot);
    const moved = target.rows[slot]!.querySelector('textarea')!;
    moved.focus();
    moved.setSelectionRange(selectionStart, selectionEnd, selectionDirection);
  }

  private moveLine(source: BlockView, index: number, target: BlockView, slot: number): void {
    const [line] = source.block.items.splice(index, 1);
    if (line === undefined) return;
    target.block.items.splice(slot, 0, line);
    if (source !== target) this.renderLines(source);
    this.renderLines(target);
    this.changed();
  }

  private labelControl(parent: HTMLElement, control: HTMLElement, key: string): void {
    const id = `rp-runner-draft-${this.dragId}-label-${++this.nextLabelId}`;
    parent.createEl('span', { cls: 'rp-sr-only', text: this.t(key), attr: { id } });
    control.setAttribute('aria-labelledby', id);
  }

  private renderLines(view: BlockView): void {
    this.endDrag();
    view.list.empty();
    view.rows.length = 0;
    const { items } = view.block;
    items.forEach((text, index) => {
      const row = view.list.createDiv({ cls: 'rp-runner-draft-row' });
      view.rows.push(row);
      const handle = createButton(row, { cls: 'rp-runner-draft-drag', text: '⠿', attr: { type: 'button', draggable: 'true' } });
      this.labelControl(row, handle, 'runnerDraft.dragLine');
      handle.addEventListener('mouseenter', () => {
        const overrides = this.getShortcuts?.();
        handle.title = (['move-up', 'move-down'] as const).map(action => {
          const keys = shortcutKeys(action, overrides);
          return keys.length ? `${this.t(shortcutLabels[action])}: ${keyLabel(keys)}` : '';
        }).filter(Boolean).join('\n');
      });
      handle.addEventListener('dragstart', event => {
        if (!event.dataTransfer || this.destroyed) return;
        this.endDrag();
        this.dragged = { view, index, row };
        this.root.addClass('is-dragging');
        row.addClass('is-drag-source');
        event.dataTransfer.setData(this.dragType, this.dragId);
        event.dataTransfer.effectAllowed = 'move';
      });
      handle.addEventListener('dragend', () => this.endDrag());
      const slot = (y: number): number => {
        const { top, height } = row.getBoundingClientRect();
        return index + (y < top + height / 2 ? 0 : 1);
      };
      row.addEventListener('dragover', event => this.atSlot(event, view, slot(event.clientY), false));
      row.addEventListener('drop', event => this.atSlot(event, view, slot(event.clientY), true));
      const editor = createTextarea(row, { cls: 'rp-runner-draft-line', attr: { rows: '1' } });
      attachTextExpansion(editor);
      this.labelControl(row, editor, 'runnerDraft.editLine');
      editor.value = text;
      const preview = row.createEl('span', { cls: 'rp-runner-draft-preview', attr: { 'aria-hidden': 'true' } });
      const updatePreview = () => preview.setText(editor.value.replace(/\r\n?|\n/g, ' '));
      updatePreview();
      editor.addEventListener('input', () => {
        items[index] = editor.value;
        updatePreview();
        growDraftTextarea(editor);
        this.changed();
      });
      const remove = createButton(row, { cls: 'rp-runner-draft-delete', text: '×', attr: { type: 'button' } });
      this.labelControl(row, remove, 'runnerDraft.deleteLine');
      remove.addEventListener('click', () => {
        items.splice(index, 1);
        this.renderLines(view);
        view.input.focus();
        this.changed();
      });
      growDraftTextarea(editor);
    });
  }
}
