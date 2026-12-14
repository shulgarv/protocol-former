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
  const panel = { top: 0, height: 80 };
  const animations: { frames: Keyframe[]; cancel: ReturnType<typeof vi.fn>; onfinish: (() => void) | null }[] = [];
  Object.assign(root, {
    getBoundingClientRect: () => panel,
    animate: (frames: Keyframe[]) => {
      const animation = { frames, cancel: vi.fn(), onfinish: null };
      animations.push(animation);
      return animation;
    },
  });
  Object.assign(pane, { querySelector: () => dom });
  Object.assign(dom, { appendChild: (node: MockEl) => dom.prepend(node) });
  let frame: FrameRequestCallback | null = null;
  const motion = { matches: true };
  vi.stubGlobal('window', {
    matchMedia: () => motion,
    requestAnimationFrame: (fn: FrameRequestCallback) => { frame = fn; return 1; },
    cancelAnimationFrame: () => { frame = null; },
  });
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect = disconnect; });
  let state = EditorState.create({ doc: 'Start', extensions: [manualAnswerExtension()] });
  const line = { bottom: 900 };
  let scrollTop = 0;
  Object.defineProperty(scroll, 'scrollTop', {
    get: () => scrollTop, set: (value: number) => { scrollTop = Math.max(0, value); },
  });
  const cm = {
    get state() { return state; }, dom, scrollDOM: scroll, contentDOM: content, get documentTop() { return -scrollTop; },
    lineBlockAt: () => line, dispatch: (spec: TransactionSpec) => { state = state.update(spec).state; },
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
  return { view, editor, events, home, other, root, scroll, disconnect, surface, input, key, paint,
    animations, panel, line, motion, dom };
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

  it('keeps the previous question still during a write and moves both edges on acknowledgement', () => {
    const s = setup();
    const actions = s.root.createDiv({ cls: 'rp-runner-session-actions' });
    s.line.bottom = 100;
    s.paint();
    expect(s.root.style.top).toBe('112px');
    actions.setAttribute('aria-busy', 'true');
    s.line.bottom = 130;
    s.scroll.dispatchEvent({ type: 'scroll' });
    s.paint();
    expect(s.root.style.top).toBe('112px');
    expect(s.animations).toHaveLength(0);

    actions.removeAttribute('aria-busy');
    s.panel.height = 160;
    s.surface.afterRender();
    expect(s.animations[0]?.frames).toEqual([
      { top: '112px', height: '80px', overflow: 'hidden' },
      { top: '142px', height: '160px', overflow: 'hidden' },
    ]);
    s.animations[0]!.onfinish!();
    s.paint();
    expect(s.animations).toHaveLength(1);
    s.surface.destroy();
  });

  it('reserves final space during motion and retargets rapid answers from the visible bounds', () => {
    const s = setup();
    s.paint();
    s.panel.height = 280;
    s.surface.afterRender();
    const first = s.animations[0]!;
    Object.assign(s.panel, { top: 320, height: 200 });
    s.scroll.dispatchEvent({ type: 'scroll' });
    s.paint();
    expect(s.dom.style['--rp-integrated-space']).toBe('304px');
    first.cancel.mockImplementation(() => { s.panel.height = 100; });
    s.surface.afterRender();
    expect(first.cancel).toHaveBeenCalledOnce();
    expect(first.onfinish).toBeNull();
    expect(s.animations[1]?.frames[0]).toMatchObject({ top: '320px', height: '200px' });
    s.surface.destroy();
    expect(s.animations[1]!.cancel).toHaveBeenCalledOnce();
  });

  it('uses the final position immediately for reduced motion', () => {
    const s = setup();
    s.motion.matches = false;
    s.paint();
    s.panel.height = 280;
    s.surface.afterRender();
    expect(s.root.style.top).toBe('308px');
    expect(s.animations).toHaveLength(0);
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
