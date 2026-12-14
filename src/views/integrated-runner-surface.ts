import { EditorView } from '@codemirror/view';
import type { Extension, Text } from '@codemirror/state';
import { MarkdownView, Notice, type Editor, type EventRef, type TFile, type Workspace } from 'obsidian';
import type { Translator } from '../i18n';
import { isConfirmChord } from '../runner/keymap';

// Scope the first keystroke to one exact CM document. F and Esc themselves
// never change the note; the separator is undone with the user's first edit.
const manualStarts = new WeakMap<EditorView, { before: Text; separator: string; current: () => boolean }>();

export function manualAnswerExtension(): Extension {
  return EditorView.inputHandler.of((view, from, to, text) => {
    const start = manualStarts.get(view);
    if (!start || !start.current() || start.before !== view.state.doc || from !== to || from !== start.before.length
      || !from || !text || /^\s/.test(text) || /\s/.test(start.before.sliceString(from - 1))
      || view.compositionStarted || view.state.readOnly || view.state.selection.ranges.length !== 1) return false;
    const insert = start.separator + text;
    view.dispatch({ changes: { from, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.type' });
    return true;
  });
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

  /** A closed editor or reading mode falls back to the same live session in the sidebar. */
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
    cm.dom.appendChild(this.root);
    this.root.addClass('rp-in-editor');
    this.root.addEventListener('keydown', this.keydown);
    cm.scrollDOM.addEventListener('scroll', this.onScroll, { passive: true });
    cm.scrollDOM.addEventListener('keydown', this.onEditorKey, true);
    this.observer = new ResizeObserver(() => this.schedule());
    this.observer.observe(cm.scrollDOM);
    this.observer.observe(cm.contentDOM);
    this.observer.observe(this.root);
    this.schedule(true);
  };

  private readonly onScroll = (): void => this.schedule();

  private schedule(follow = false): void {
    if (this.disposed || !this.attached) return;
    this.followNext ||= follow;
    if (this.frame !== null) return;
    this.frame = window.requestAnimationFrame(() => {
      this.frame = null;
      const a = this.current();
      if (!a) { this.sync(); return; }
      if (a.cm.scrollDOM.clientHeight === 0) return;
      this.place(a.cm, this.followNext);
      this.followNext = false;
    });
  }

  private place(cm: EditorView, reveal: boolean): void {
    const viewport = cm.scrollDOM.getBoundingClientRect();
    const box = cm.dom.getBoundingClientRect();
    const content = cm.contentDOM.getBoundingClientRect();
    const gap = 12;
    const left = Math.max(viewport.left + gap, content.left);
    const width = Math.min(content.right, viewport.right - gap) - left;
    this.root.setCssProps({
      left: `${left - box.left}px`, width: `${Math.max(0, width)}px`, 'max-height': `${viewport.height * 0.48}px`,
    });
    const height = this.root.offsetHeight;
    const limit = viewport.bottom - height - gap;
    const desired = this.follow ? Math.min(limit, viewport.top + viewport.height * 0.56) : limit;
    // Reserve room only in the attached editor, leaving all Markdown untouched.
    cm.dom.setCssProps({ '--rp-integrated-space': `${Math.ceil(viewport.bottom - desired + gap)}px` });
    const end = cm.documentTop + cm.lineBlockAt(cm.state.doc.length).bottom + gap;
    const before = cm.scrollDOM.scrollTop;
    if (reveal && (this.follow || end > limit)) cm.scrollDOM.scrollTop += end - desired;
    const natural = end - (cm.scrollDOM.scrollTop - before);
    const top = Math.max(viewport.top, Math.min(natural, limit));
    this.root.setCssProps({ top: `${top - box.top}px` });
    this.root.toggleClass('rp-pinned', natural > limit + 1);
  }

  afterRender(): void {
    this.cancelManual();
    this.root.scrollTop = 0;
    this.schedule(!this.current()?.cm.hasFocus);
  }

  focus(): void {
    if (this.disposed) return;
    this.cancelManual();
    const a = this.current();
    if (a) this.workspace.setActiveLeaf(a.view.leaf, { focus: false });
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
    this.observer?.disconnect();
    this.observer = null;
    if (this.frame !== null) window.cancelAnimationFrame(this.frame);
    this.frame = null;
    this.followNext = false;
    cm.scrollDOM.removeEventListener('scroll', this.onScroll);
    cm.scrollDOM.removeEventListener('keydown', this.onEditorKey, true);
    cm.dom.style.removeProperty('--rp-integrated-space');
    this.root.removeEventListener('keydown', this.keydown);
    this.root.removeClass('rp-in-editor');
    this.root.removeClass('rp-pinned');
    for (const prop of ['left', 'top', 'width', 'max-height']) this.root.style.removeProperty(prop);
    this.home.prepend(this.root);
  }

  destroy(): void {
    this.disposed = true;
    for (const ref of this.refs) this.workspace.offref(ref);
    this.detach();
  }
}
