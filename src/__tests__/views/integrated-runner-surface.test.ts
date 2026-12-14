import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorState, type TransactionSpec } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { MarkdownView, TFile, type Workspace } from 'obsidian';
import { defaultT } from '../../i18n';
import { IntegratedRunnerSurface, manualAnswerExtension } from '../../views/integrated-runner-surface';
import { makeEl, type MockEl, type MockEvent } from '../runner/runner-renderer-host-fixtures';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function setup() {
  const file = new TFile();
  const other = new TFile();
  const root = makeEl(), home = makeEl(), pane = makeEl();
  const dom = pane.createDiv();
  const scroll = dom.createDiv();
  const content = scroll.createDiv();
  function box(el: MockEl) {
    Object.assign(el.style, { removeProperty: vi.fn() });
    Object.assign(el, { isConnected: true, clientHeight: 600, scrollTop: 0,
      getBoundingClientRect: () => ({ top: 0, bottom: 600, height: 600, left: 0, right: 700 }) });
  }
  [root, pane, dom, scroll, content].forEach(box);
  Object.assign(pane, { querySelector: () => dom });
  Object.assign(dom, { appendChild: (node: MockEl) => dom.prepend(node) });
  let frame: FrameRequestCallback | null = null;
  vi.stubGlobal('window', {
    requestAnimationFrame: (fn: FrameRequestCallback) => { frame = fn; return 1; },
    cancelAnimationFrame: () => { frame = null; },
  });
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect = disconnect; });
  let state = EditorState.create({ doc: 'Start', extensions: [manualAnswerExtension()] });
  const cm = {
    get state() { return state; }, dom, scrollDOM: scroll, contentDOM: content, documentTop: 0,
    lineBlockAt: () => ({ bottom: 900 }), dispatch: (spec: TransactionSpec) => { state = state.update(spec).state; },
  } as unknown as EditorView;
  vi.spyOn(EditorView, 'findFromDOM').mockReturnValue(cm);
  const editor = { getValue: () => state.doc.toString(), focus: vi.fn(), offsetToPos: (n: number) => n, setCursor: vi.fn() };
  const view = Object.assign(new MarkdownView({} as never), { file, editor, contentEl: pane, getMode: () => 'source' });
  const events = new Map<string, () => void>();
  const workspace = {
    on: (name: string, handler: () => void) => { events.set(name, handler); return name; },
    offref: (name: string) => events.delete(name), getLeavesOfType: () => [{ view }], setActiveLeaf: vi.fn(),
  };
  const surface = new IntegratedRunnerSurface(workspace as unknown as Workspace, file, root as unknown as HTMLElement,
    home as unknown as HTMLElement, true, defaultT, vi.fn(), '\n');
  const input = (value: string) => state.facet(EditorView.inputHandler).some(handler =>
    handler(cm, state.doc.length, state.doc.length, value, () => state.update()));
  const key = (key: string) => {
    const preventDefault = vi.fn();
    scroll.dispatchEvent({ type: 'keydown', key, ctrlKey: key === ' ', target: content,
      preventDefault, stopPropagation: vi.fn() } as MockEvent);
    return preventDefault;
  };
  const paint = () => { const task = frame; frame = null; task?.(0); };
  return { view, editor, events, home, other, root, scroll, disconnect, surface, input, key, paint };
}

describe('Integrated runner attachment', () => {
  it('only captures confirmation during an explicit manual answer; Escape keeps the edit', () => {
    const s = setup();
    const confirm = vi.fn();
    expect(s.key(' ')).not.toHaveBeenCalled();
    expect(s.input('X')).toBe(false);
    s.surface.beginManual(confirm);
    expect(s.editor.setCursor).toHaveBeenCalledWith(5);
    s.key(' ');
    expect(confirm).not.toHaveBeenCalled();
    expect(s.input('Handwritten')).toBe(true);
    expect(s.input('!')).toBe(false);
    s.key('Escape');
    expect(s.editor.getValue()).toBe('Start\nHandwritten');
    expect(confirm).not.toHaveBeenCalled();
    s.surface.beginManual(confirm);
    s.input('More');
    s.key(' ');
    s.key(' ');
    expect(confirm).toHaveBeenCalledOnce();
    s.surface.destroy();
  });

  it('pins on scroll, falls back on note replacement and releases callbacks on disposal', () => {
    const s = setup();
    s.paint();
    expect(s.root.hasClass('rp-in-editor')).toBe(true);
    Object.assign(s.scroll, { scrollTop: 0 });
    s.scroll.dispatchEvent({ type: 'scroll' });
    s.paint();
    expect(s.root.hasClass('rp-pinned')).toBe(true);
    const confirm = vi.fn();
    s.surface.beginManual(confirm);
    s.view.file = s.other;
    expect(s.input('Foreign')).toBe(false);
    expect(s.key(' ')).not.toHaveBeenCalled();
    s.events.get('file-open')!();
    expect(s.home.contains(s.root)).toBe(true);
    expect(s.root.hasClass('rp-in-editor')).toBe(false);
    expect(s.surface.answering).toBe(false);
    expect(s.disconnect).toHaveBeenCalledOnce();
    s.surface.destroy();
    s.paint();
    expect(s.events.size).toBe(0);
    expect(confirm).not.toHaveBeenCalled();
  });
});
