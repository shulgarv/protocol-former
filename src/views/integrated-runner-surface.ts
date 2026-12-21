import { EditorView } from '@codemirror/view';
import type { Extension, Text } from '@codemirror/state';
import { MarkdownView, Notice, type Editor, type EventRef, type TFile, type Workspace } from 'obsidian';
import type { Translator } from '../i18n';
import { isConfirmChord } from '../runner/keymap';

// Scope the first keystroke to one exact CM document. F and Esc themselves
// never change the note; the separator is undone with the user's first edit.
const manualStarts = new WeakMap<EditorView, { before: Text; separator: string; current: () => boolean }>();

// An editor append can ask CM to reveal a selection left near the start of
// the note. Don't let that request race the runner's reveal of the last line.
const ownsReveal = new WeakMap<EditorView, () => boolean>();

export function integratedRunnerExtension(): Extension {
  const manualInput = EditorView.inputHandler.of((view, from, to, text) => {
    const start = manualStarts.get(view);
    if (!start || !start.current() || start.before !== view.state.doc || from !== to || from !== start.before.length
      || !from || !text || /^\s/.test(text) || /\s/.test(start.before.sliceString(from - 1))
      || view.compositionStarted || view.state.readOnly || view.state.selection.ranges.length !== 1) return false;
    const insert = start.separator + text;
    view.dispatch({ changes: { from, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.type' });
    return true;
  });
  // Obsidian 1.7.4 ships a CodeMirror without the optional scroll guard.
  if (!EditorView.scrollHandler) return [manualInput];
  const guardCursor = EditorView.scrollHandler.of((view, range) =>
    range.head === view.state.selection.main.head && ownsReveal.get(view)?.() === true && !view.hasFocus);
  return [manualInput, guardCursor];
}

const PANEL_GAP = 12;
const FOLLOW_HEIGHT_RATIO = 0.28;
const MIN_FOLLOW_HEIGHT = 152;

interface Placement {
  top: number;
  height: number;
  scroll: number;
}

interface Attachment {
  view: MarkdownView;
  cm: EditorView;
  editor: Editor;
}

/** The editor owns scrolling; the session owns its DOM. Never put interactive
 * controls in contentDOM or a virtualized widget that CM can discard on scroll. */
export class IntegratedRunnerSurface {
  private attached: Attachment | null = null;
  private readonly refs: EventRef[] = [];
  private frame: number | null = null;
  private observer: ResizeObserver | null = null;
  private followNext = false;
  private settlingStep = false;
  private placement: Placement | null = null;
  private motion: { from: Placement; to: Placement; start: number; duration: number; continuing: boolean } | null = null;
  private reservedSpace = 0;
  private viewportOffset = 0;
  private disposed = false;
  private manual: { before: Text; confirm: () => void; onEnd?: () => void } | null = null;

  constructor(
    private readonly workspace: Workspace,
    private readonly file: TFile,
    private readonly root: HTMLElement,
    private readonly home: HTMLElement,
    private readonly follow: boolean,
    private readonly t: Translator,
    private readonly keydown: (event: KeyboardEvent) => void,
    private readonly separator: string,
  ) {
    // Keep the question detached until its own editor is available.
    root.remove();
    root.addClass('rp-integrated-runner');
    this.refs.push(workspace.on('layout-change', this.sync), workspace.on('file-open', this.sync),
      workspace.on('active-leaf-change', this.sync), workspace.on('editor-change', editor => {
        if (editor !== this.attached?.editor) return;
        const cm = this.attached.cm;
        this.schedule(this.manual !== null && cm.state.selection.main.head === cm.state.doc.length);
      }));
    this.sync();
  }

  private current(): Attachment | null {
    const a = this.attached;
    return a && a.view.file === this.file && a.view.editor === a.editor && a.view.getMode() === 'source'
      && a.view.contentEl.contains(a.cm.dom) && a.cm.dom.isConnected ? a : null;
  }

  /** Pause the question in reading mode; keep the draft and session alive. */
  private readonly sync = (): void => {
    if (this.disposed) return;
    const active = this.workspace.activeEditor;
    let next: Attachment | null = null;
    for (const leaf of this.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view;
      if (!(view instanceof MarkdownView) || view.file !== this.file || view.getMode() !== 'source'
        || view.contentEl.ownerDocument !== this.home.ownerDocument || !view.contentEl.isConnected) continue;
      const dom = view.contentEl.querySelector<HTMLElement>('.markdown-source-view .cm-editor');
      const cm = dom && EditorView.findFromDOM?.(dom);
      if (!cm || cm.dom !== dom) continue;
      if (!next || this.attached?.view === view) next = { view, cm, editor: view.editor };
      if (active?.file === this.file && active.editor === view.editor) {
        next = { view, cm, editor: view.editor };
        break;
      }
    }
    if (next && this.attached?.cm === next.cm && this.current()) { this.schedule(); return; }
    this.detach();
    if (!next) return;
    this.attached = next;
    const { cm } = next;
    ownsReveal.set(cm, () => !this.manual && this.current() !== null
      && (this.settlingStep || this.motion !== null || this.writing()));
    cm.dom.appendChild(this.root);
    this.root.addClass('rp-in-editor');
    this.root.addEventListener('keydown', this.keydown);
    cm.scrollDOM.addEventListener('scroll', this.onScroll, { passive: true });
    cm.scrollDOM.addEventListener('keydown', this.onEditorKey, true);
    this.observer = new ResizeObserver(entries => {
      // The panel's animated height is not a new layout request.
      if (!this.motion || entries.some(entry => entry.target !== this.root)) this.schedule();
    });
    this.observer.observe(cm.scrollDOM);
    this.observer.observe(cm.contentDOM);
    this.observer.observe(this.root);
    this.schedule(true);
  };

  private writing(): boolean {
    return this.root.querySelector('.rp-runner-session-actions')?.getAttribute('aria-busy') === 'true';
  }

  private readonly onScroll = (): void => this.schedule();

  private schedule(follow = false): void {
    if (this.disposed || !this.attached) return;
    this.followNext ||= follow;
    if (this.frame !== null) return;
    this.frame = window.requestAnimationFrame(time => {
      this.frame = null;
      this.settlingStep = false;
      const a = this.current();
      if (!a) { this.sync(); return; }
      const { cm } = a;
      if (cm.scrollDOM.clientHeight === 0) return;
      if (this.motion && this.placement) {
        // A wheel/scrollbar gesture must win over the automatic reveal.
        if (!this.followNext && Math.abs(cm.scrollDOM.scrollTop - this.placement.scroll) < 1) {
          this.advanceMotion(cm, time);
          return;
        }
        this.stopMotion();
      }
      // Appending can resize the document before the write is acknowledged.
      if (this.placement && this.writing()) return;
      this.place(cm, this.followNext);
      this.followNext = false;
    });
  }

  private place(cm: EditorView, reveal: boolean, step = false): void {
    const previousTarget = this.motion?.to.scroll;
    this.stopMotion();
    const viewport = cm.scrollDOM.getBoundingClientRect();
    const box = cm.dom.getBoundingClientRect();
    this.viewportOffset = viewport.top - box.top;
    const content = cm.contentDOM.getBoundingClientRect();
    const left = Math.max(viewport.left + PANEL_GAP, content.left);
    const width = Math.min(content.right, viewport.right - PANEL_GAP) - left;
    // A stable lower band fits several rows. Extra options scroll inside the
    // panel instead of pushing the whole report up when the question changes.
    const ceiling = viewport.height * 0.48;
    const maxHeight = this.follow
      ? Math.min(ceiling, Math.max(MIN_FOLLOW_HEIGHT, Math.round(viewport.height * FOLLOW_HEIGHT_RATIO)))
      : ceiling;
    this.root.setCssProps({
      left: `${left - box.left}px`, width: `${Math.max(0, width)}px`, 'max-height': `${maxHeight}px`,
    });
    const height = this.root.getBoundingClientRect().height;
    const limit = viewport.bottom - height - PANEL_GAP;
    // In follow mode every question fits below the same line, even when the
    // number of answer rows changes. Otherwise use all available note space.
    const desired = this.follow ? viewport.bottom - maxHeight - PANEL_GAP : limit;
    const space = Math.ceil(viewport.bottom - desired + PANEL_GAP);
    if (space > this.reservedSpace) this.reserve(cm, space);

    // After an append CM may still estimate the height of the entire wrapped
    // paragraph. Use the actual line box when rendered, never a virtual gap.
    const last = cm.contentDOM.lastElementChild;
    const length = cm.state.doc.length;
    const bottom = last?.classList.contains('cm-line') && cm.viewport.to === length
      ? last.getBoundingClientRect().bottom
      : cm.documentTop + cm.lineBlockAt(length).bottom;
    const end = bottom + PANEL_GAP;
    const before = cm.scrollDOM.scrollTop;
    const overflow = reveal && end - desired >= 1 ? end - desired : 0;
    const scroll = before + overflow;
    const natural = end - overflow;
    // A shorter panel frees room for subsequent lines. Don't scroll backwards
    // to fill it, or let a padding reduction force the browser to do so.
    if (space < this.reservedSpace) {
      const needed = Math.ceil(viewport.bottom - end + PANEL_GAP);
      this.reserve(cm, Math.max(space, Math.min(this.reservedSpace, needed)));
    }
    // A rounded scrollTop must not nudge the text baseline on the settling frame.
    const anchor = Math.abs(natural - desired) < 1 ? desired : natural;
    const top = Math.max(viewport.top, Math.min(anchor, limit)) - box.top;
    this.root.toggleClass('rp-pinned', natural > limit + 1);

    const from = this.placement;
    const to = { top, height, scroll };
    const moved = from && (Math.abs(from.top - top) >= 1 || Math.abs(from.height - height) >= 1);
    if (step && from && from.height && height && (moved || overflow > 0)
      && window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
      // Some hosts restore the old cursor's scroll position during save. The
      // last painted frame, not that transient offset, starts the next step.
      const startScroll = Math.min(scroll, Math.max(before, from.scroll));
      // Only a new multi-line insertion gets extra time. Repeated answers
      // must not keep restarting the slow part of the curve and build up lag.
      const continuing = previousTarget !== undefined && previousTarget > startScroll + 1;
      const added = scroll - (continuing ? previousTarget : startScroll);
      const duration = 200 + Math.min(120, Math.max(0, added - 60));
      this.motion = { from: { ...from, scroll: startScroll }, to, start: performance.now(), duration, continuing };
      this.root.addClass('rp-stepping');
      if (this.root.scrollHeight <= this.root.clientHeight) this.root.setCssProps({ overflow: 'hidden' });
      this.draw(cm, this.motion.from);
      this.schedule();
    } else {
      this.draw(cm, to);
    }
  }

  private reserve(cm: EditorView, space: number): void {
    if (space === this.reservedSpace) return;
    this.reservedSpace = space;
    cm.dom.setCssProps({ '--rp-integrated-space': `${space}px` });
  }

  private draw(cm: EditorView, position: Placement): void {
    const { top, height, scroll } = position;
    if (Math.abs(cm.scrollDOM.scrollTop - scroll) >= 0.5) cm.scrollDOM.scrollTop = scroll;
    // The browser rounds scrollTop to device pixels. Compare against what it accepted.
    this.placement = { top, height, scroll: cm.scrollDOM.scrollTop };
    const edge = Math.max(0, top - this.viewportOffset - PANEL_GAP);
    cm.scrollDOM.setCssProps({ '--rp-integrated-edge': `${edge}px` });
    this.root.setCssProps({ top: `${top}px`, ...(this.motion ? { height: `${height}px` } : {}) });
  }

  private advanceMotion(cm: EditorView, time: number): void {
    if (!this.motion) return;
    const { from, to, start, duration, continuing } = this.motion;
    const t = Math.min(1, Math.max(0, (time - start) / duration));
    const progress = continuing ? t * (2 - t) : t * t * (3 - 2 * t);
    const interpolate = (a: number, b: number) => a + (b - a) * progress;
    this.draw(cm, {
      top: interpolate(from.top, to.top), height: interpolate(from.height, to.height),
      scroll: interpolate(from.scroll, to.scroll),
    });
    if (t === 1) this.stopMotion();
    // Reconcile any editor reflow after the last frame.
    this.schedule();
  }

  afterRender(): void {
    this.cancelManual();
    this.root.scrollTop = 0;
    const cm = this.current()?.cm;
    if (!cm || !this.placement || !cm.scrollDOM.clientHeight) {
      this.stopMotion();
      this.schedule(!cm?.hasFocus);
      return;
    }
    // A fast save can finish before CM measures the append, even if there's
    // no animation (same line or reduced motion). Cover that frame too.
    this.settlingStep = true;
    this.schedule();
    // Retarget rapid answers from the last frame, not the previous destination.
    this.place(cm, this.followNext || !cm.hasFocus, true);
    this.followNext = false;
  }

  private stopMotion(): void {
    if (!this.motion) return;
    this.motion = null;
    this.root.removeClass('rp-stepping');
    this.root.style.removeProperty('height');
    this.root.style.removeProperty('overflow');
  }

  focus(): void {
    if (this.disposed) return;
    this.cancelManual();
    const a = this.current();
    if (!a) { new Notice(this.t('runnerDraft.noEditor')); return; }
    this.workspace.setActiveLeaf(a.view.leaf, { focus: false });
    this.root.focus({ preventScroll: true });
    this.schedule(true);
  }

  toggleFocus(view: MarkdownView): boolean {
    if (this.current()?.view !== view) return false;
    if (this.root.contains(this.root.ownerDocument.activeElement)) view.editor.focus();
    else this.focus();
    return true;
  }

  get answering(): boolean { return this.manual !== null; }
  get available(): boolean { return this.current() !== null; }

  beginManual(confirm: () => void, onEnd?: () => void): void {
    const a = this.current();
    if (!a) { new Notice(this.t('runnerDraft.noEditor')); return; }
    this.workspace.setActiveLeaf(a.view.leaf, { focus: false });
    if (this.current() !== a) return;
    this.stopMotion();
    const before = a.cm.state.doc;
    this.manual = { before, confirm, onEnd };
    manualStarts.set(a.cm, { before, separator: this.separator, current: () => this.current() === a });
    this.root.addClass('rp-manual-active');
    a.editor.setCursor(a.editor.offsetToPos(before.length));
    a.editor.focus();
    this.schedule(true);
  }

  finishManual(): void {
    const a = this.current();
    if (!a || !this.manual) return;
    const text = a.editor.getValue().trim();
    if (!text || text === this.manual.before.toString().trim()) {
      new Notice(this.t('integratedRunner.writeFirst'));
      a.editor.focus();
      return;
    }
    const { confirm } = this.manual;
    this.focus();
    confirm();
  }

  private cancelManual(): void {
    if (!this.manual) return;
    if (this.attached) manualStarts.delete(this.attached.cm);
    const { onEnd } = this.manual;
    this.manual = null;
    this.root.removeClass('rp-manual-active');
    onEnd?.();
  }

  private readonly onEditorKey = (event: KeyboardEvent): void => {
    const a = this.current();
    if (!a || !this.manual || event.isComposing || event.keyCode === 229 || !a.cm.contentDOM.contains(event.target as Node)) return;
    if (!isConfirmChord(event) && event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (event.key === 'Escape') this.focus();
    else this.finishManual();
  };

  private detach(): void {
    if (!this.attached) return;
    const { cm } = this.attached;
    this.cancelManual();
    this.attached = null;
    ownsReveal.delete(cm);
    this.settlingStep = false;
    this.observer?.disconnect();
    this.observer = null;
    if (this.frame !== null) window.cancelAnimationFrame(this.frame);
    this.frame = null;
    this.followNext = false;
    this.stopMotion();
    this.placement = null;
    cm.scrollDOM.removeEventListener('scroll', this.onScroll);
    cm.scrollDOM.removeEventListener('keydown', this.onEditorKey, true);
    this.reservedSpace = 0;
    cm.dom.style.removeProperty('--rp-integrated-space');
    cm.scrollDOM.style.removeProperty('--rp-integrated-edge');
    this.root.removeEventListener('keydown', this.keydown);
    this.root.removeClass('rp-in-editor');
    this.root.removeClass('rp-pinned');
    for (const prop of ['left', 'top', 'width', 'max-height']) this.root.style.removeProperty(prop);
    this.root.remove();
  }

  destroy(): void {
    this.disposed = true;
    for (const ref of this.refs) this.workspace.offref(ref);
    this.detach();
  }
}
