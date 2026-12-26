import { afterEach, describe, expect, it, vi } from 'vitest';
import { EditorSelection, EditorState, type TransactionSpec } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { MarkdownView, TFile, type Workspace } from 'obsidian';
import { defaultT } from '../../i18n';
import { IntegratedRunnerSurface, integratedRunnerExtension } from '../../views/integrated-runner-surface';
import { makeEl, type MockEl, type MockEvent } from '../runner/runner-renderer-host-fixtures';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('can load the plugin on older CodeMirror hosts without a scroll handler', () => {
  const scrollHandler = EditorView.scrollHandler;
  try {
    Reflect.deleteProperty(EditorView, 'scrollHandler');
    const state = EditorState.create({ extensions: [integratedRunnerExtension()] });
    expect(state.facet(EditorView.inputHandler)).toHaveLength(0);
  } finally {
    EditorView.scrollHandler = scrollHandler;
  }
});

function setup(follow = true) {
  const file = new TFile();
  const other = new TFile();
  const root = makeEl(), home = makeEl(), pane = makeEl();
  const dom = pane.createDiv();
  const scroll = dom.createDiv();
  const content = scroll.createDiv();
  function box(el: MockEl) {
    Object.assign(el.style, { removeProperty: (key: string) => { delete el.style[key]; } });
    Object.assign(el, { isConnected: true, clientHeight: 600, scrollTop: 0,
      getBoundingClientRect: () => ({ top: 0, bottom: 600, height: 600, left: 0, right: 700 }) });
  }
  [root, pane, dom, scroll, content].forEach(box);
  const panel = { height: 80 };
  Object.assign(root, { getBoundingClientRect: () => ({
    height: Math.min(panel.height, parseFloat(root.style['max-height'] ?? '') || Infinity),
  }) });
  let now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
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
  let state = EditorState.create({ doc: 'Start', extensions: [integratedRunnerExtension()] });
  const line = { bottom: 900 };
  let scrollTop = 0;
  Object.defineProperty(scroll, 'scrollTop', {
    get: () => scrollTop, set: (value: number) => { scrollTop = Math.max(0, value); },
  });
  const cm = {
    get state() { return state; }, dom, scrollDOM: scroll, contentDOM: content, get documentTop() { return -scrollTop; },
    get viewport() { return { from: 0, to: state.doc.length }; }, lineBlockAt: () => line,
    dispatch: (spec: TransactionSpec) => { state = state.update(spec).state; },
  } as unknown as EditorView;
  vi.spyOn(EditorView, 'findFromDOM').mockReturnValue(cm);
  const editor = { getValue: () => state.doc.toString(), focus: vi.fn(), offsetToPos: (n: number) => n, setCursor: vi.fn() };
  const view = Object.assign(new MarkdownView({} as never), { file, editor, contentEl: pane, getMode: (): 'source' | 'preview' => 'source' });
  const events = new Map<string, () => void>();
  const workspace = {
    on: (name: string, handler: () => void) => { events.set(name, handler); return name; },
    offref: (name: string) => events.delete(name), getLeavesOfType: () => [{ view }], setActiveLeaf: vi.fn(),
  };
  const surface = new IntegratedRunnerSurface(workspace as unknown as Workspace, file, root as unknown as HTMLElement,
    home as unknown as HTMLElement, follow, defaultT, vi.fn(), '\n');
  const revealCursor = (range = state.selection.main) => state.facet(EditorView.scrollHandler).some(handler =>
    handler(cm, range, { x: 'nearest', y: 'nearest', xMargin: 5, yMargin: 5 }));
  const input = (value: string) => state.facet(EditorView.inputHandler).some(handler =>
    handler(cm, state.doc.length, state.doc.length, value, () => state.update()));
  const type = (value: string) => {
    const head = state.selection.main.head;
    state = state.update({
      changes: { from: head, insert: value },
      selection: { anchor: head + value.length },
      userEvent: 'input.type',
    }).state;
  };
  const key = (key: string) => {
    const preventDefault = vi.fn();
    scroll.dispatchEvent({ type: 'keydown', key, ctrlKey: key === ' ', target: content,
      preventDefault, stopPropagation: vi.fn() } as MockEvent);
    return preventDefault;
  };
  const paint = (ms = 0) => { now += ms; const task = frame; frame = null; task?.(now); };
  return { view, editor, events, home, other, root, scroll, disconnect, surface, input, type, key, paint, revealCursor, cm,
    scrollTop: () => scrollTop, panel, line, motion, dom };
}

describe('Integrated runner attachment', () => {
  it('inserts an empty line on manual start and rolls it back when Escape cancels without typing', () => {
    const s = setup();
    const confirm = vi.fn();
    expect(s.key(' ')).not.toHaveBeenCalled();
    expect(s.cm.state.doc.toString()).toBe('Start');
    s.surface.beginManual(confirm);
    expect(s.cm.state.doc.toString()).toBe('Start\n');
    expect(s.cm.state.selection.main.head).toBe(6);
    expect(s.root.hasClass('rp-manual-active')).toBe(true);
    s.key('Escape');
    expect(s.cm.state.doc.toString()).toBe('Start');
    expect(s.cm.state.selection.main.head).toBe(5);
    expect(s.root.hasClass('rp-manual-active')).toBe(false);
    expect(s.surface.answering).toBe(false);
    expect(confirm).not.toHaveBeenCalled();
    s.surface.destroy();
  });

  it('keeps typed text and returns focus to the runner on Ctrl+Space without confirming', () => {
    const s = setup();
    const confirm = vi.fn();
    s.surface.beginManual(confirm);
    s.key(' ');
    expect(confirm).not.toHaveBeenCalled();
    expect(s.cm.state.doc.toString()).toBe('Start');
    expect(s.root.focusCount).toBe(1);
    s.surface.beginManual(confirm);
    s.type('Handwritten');
    s.key('Escape');
    expect(s.editor.getValue()).toBe('Start\nHandwritten');
    expect(confirm).not.toHaveBeenCalled();
    s.surface.beginManual(confirm);
    expect(s.cm.state.doc.toString()).toBe('Start\nHandwritten\n');
    s.type('More');
    const before = s.root.focusCount;
    s.key(' ');
    s.key(' ');
    expect(confirm).not.toHaveBeenCalled();
    expect(s.cm.state.doc.toString()).toBe('Start\nHandwritten\nMore');
    expect(s.surface.answering).toBe(false);
    expect(s.root.focusCount).toBe(before + 1);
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
    expect(s.root.hasClass('rp-stepping')).toBe(false);

    actions.removeAttribute('aria-busy');
    s.panel.height = 160;
    s.surface.afterRender();
    expect(s.root.style).toMatchObject({ top: '112px', height: '80px', overflow: 'hidden' });
    s.paint(100);
    expect(s.root.style).toMatchObject({ top: '127px', height: '120px' });
    s.paint(100);
    expect(s.root.style.top).toBe('142px');
    expect(s.root.style.height).toBeUndefined();
    expect(s.root.style.overflow).toBeUndefined();
    s.surface.destroy();
  });

  it.each([900, 90_000])('scrolls by one new line regardless of note length (%i) or option count', bottom => {
    const s = setup();
    s.line.bottom = bottom;
    s.paint();
    const top = s.root.style.top;
    for (const height of [80, 288, 80, 280, 100]) {
      const before = s.scrollTop();
      s.panel.height = height;
      s.line.bottom += 28;
      s.surface.afterRender();
      expect(s.scrollTop()).toBe(before);
      s.paint(100);
      expect(s.scrollTop()).toBe(before + 14);
      s.scroll.dispatchEvent({ type: 'scroll' });
      s.paint(100);
      s.paint();
      expect(s.scrollTop()).toBe(before + 28);
      expect(s.root.style.top).toBe(top);
      expect(s.root.hasClass('rp-stepping')).toBe(false);
    }
    s.surface.destroy();
  });

  it('keeps the question in the lower band without moving it for a long list of answers', () => {
    const s = setup();
    s.paint();
    expect(s.root.style.top).toBe('420px');
    const before = s.scrollTop();
    s.panel.height = 500;
    s.surface.afterRender();
    s.paint(200);
    expect(s.root.style.top).toBe('420px');
    expect(parseFloat(s.root.style['max-height']!)).toBeCloseTo(168);
    expect(s.scrollTop()).toBe(before);
    s.surface.destroy();
  });

  it('prevents a reveal of the old cursor during save and animation, not normal editor scrolling', () => {
    const s = setup();
    const actions = s.root.createDiv({ cls: 'rp-runner-session-actions' });
    s.line.bottom = 90_000;
    s.paint();
    const before = s.scrollTop();
    actions.setAttribute('aria-busy', 'true');
    s.line.bottom += 28;
    expect(s.revealCursor()).toBe(true);
    expect(s.revealCursor(EditorSelection.cursor(3))).toBe(false);
    s.paint();
    expect(s.scrollTop()).toBe(before);
    actions.removeAttribute('aria-busy');
    s.surface.afterRender();
    s.paint(100);
    expect(s.revealCursor()).toBe(true);
    expect(s.scrollTop()).toBe(before + 14);
    s.paint(100);
    expect(s.scrollTop()).toBe(before + 28);
    expect(s.revealCursor()).toBe(false);
    actions.setAttribute('aria-busy', 'true');
    Object.assign(s.cm, { hasFocus: true });
    expect(s.revealCursor()).toBe(false);
    Object.assign(s.cm, { hasFocus: false });
    s.surface.destroy();
    expect(s.revealCursor()).toBe(false);
  });

  it.each([4000, 14_000])('uses the measured end of a wrapped paragraph instead of a stale %ipx estimate', estimate => {
    const s = setup();
    s.line.bottom = 9000;
    s.paint();
    const before = s.scrollTop();
    s.line.bottom = estimate;
    Object.defineProperty(s.cm.contentDOM, 'lastElementChild', { value: {
      classList: { contains: (cls: string) => cls === 'cm-line' },
      getBoundingClientRect: () => ({ bottom: 9028 - s.scrollTop() }),
    } });
    s.surface.afterRender();
    s.paint(100);
    expect(s.scrollTop()).toBe(before + 14);
    expect(s.root.style.top).toBe('420px');
    s.paint(100);
    s.paint();
    expect(s.scrollTop()).toBe(before + 28);
    expect(s.root.style.top).toBe('420px');
    s.surface.destroy();
  });

  it('does not mistake the last rendered line for the end of a virtualized document', () => {
    const s = setup();
    Object.defineProperty(s.cm, 'viewport', { value: { from: 0, to: 2 } });
    Object.defineProperty(s.cm.contentDOM, 'lastElementChild', { value: {
      classList: { contains: () => true }, getBoundingClientRect: () => ({ bottom: 200 }),
    } });
    s.paint();
    expect(s.scrollTop()).toBe(492);
    s.surface.destroy();
  });

  it('covers an instant save on the same line until the editor measures it', () => {
    const s = setup();
    s.paint();
    const before = s.scrollTop();
    s.surface.afterRender();
    expect(s.revealCursor()).toBe(true);
    s.paint();
    expect(s.scrollTop()).toBe(before);
    expect(s.revealCursor()).toBe(false);
    s.surface.destroy();
  });

  it('does not animate the entire report if the host reset scrollTop during a write', () => {
    const s = setup();
    s.line.bottom = 90_000;
    s.paint();
    const before = s.scrollTop();
    s.line.bottom += 28;
    Object.assign(s.scroll, { scrollTop: 0 });
    s.surface.afterRender();
    expect(s.scrollTop()).toBe(before);
    s.paint(100);
    expect(s.scrollTop()).toBe(before + 14);
    s.paint(100);
    expect(s.scrollTop()).toBe(before + 28);
    s.surface.destroy();
  });

  it('scrolls only the overflow when the text first reaches the question', () => {
    const s = setup();
    s.line.bottom = 400;
    s.paint();
    s.line.bottom += 14;
    s.surface.afterRender();
    s.paint(200);
    expect(s.scrollTop()).toBe(6);
    s.panel.height = 288;
    s.surface.afterRender();
    s.paint(200);
    expect(s.scrollTop()).toBe(6);
    s.surface.destroy();
  });

  it('gives a larger insertion more time without losing the last line', () => {
    const s = setup();
    s.paint();
    const before = s.scrollTop();
    s.line.bottom += 240;
    s.surface.afterRender();
    s.paint(160);
    expect(s.scrollTop()).toBe(before + 120);
    s.paint(160);
    expect(s.scrollTop()).toBe(before + 240);
    s.surface.destroy();
  });

  it('does not build up a long catch-up scroll during rapid answers', () => {
    const s = setup();
    s.paint();
    const before = s.scrollTop();
    for (let i = 1; i <= 12; i++) {
      s.line.bottom += 28;
      s.surface.afterRender();
      s.paint(80);
      const remaining = before + i * 28 - s.scrollTop();
      expect(remaining).toBeGreaterThanOrEqual(0);
      expect(remaining).toBeLessThan(28);
    }
    s.paint(120);
    expect(s.scrollTop()).toBe(before + 12 * 28);
    s.surface.destroy();
  });

  it('uses the room freed by a shorter docked question instead of scrolling backwards', () => {
    const s = setup(false);
    s.panel.height = 280;
    s.paint();
    const before = s.scrollTop();
    s.line.bottom += 20;
    s.panel.height = 80;
    s.surface.afterRender();
    expect(s.scrollTop()).toBe(before);
    s.paint(100);
    expect(s.dom.style['--rp-integrated-space']).toBe('284px');
    expect(s.scrollTop()).toBe(before);
    expect(s.root.style).toMatchObject({ top: '318px', height: '180px' });
    expect(s.scroll.style['--rp-integrated-edge']).toBe('306px');
    s.paint(100);
    s.paint();
    expect(s.scrollTop()).toBe(before);
    expect(s.root.style.top).toBe('328px');
    s.line.bottom += 190;
    s.surface.afterRender();
    s.paint(200);
    expect(s.dom.style['--rp-integrated-space']).toBe('104px');
    expect(s.scrollTop()).toBe(before + 10);
    expect(s.root.style.top).toBe('508px');
    s.surface.destroy();
  });

  it('retargets rapid answers from the visible bounds and cancels pending frames on detach', () => {
    const s = setup();
    s.paint();
    s.panel.height = 280;
    s.line.bottom += 40;
    s.surface.afterRender();
    s.paint(100);
    const before = s.scrollTop();
    expect(s.root.style).toMatchObject({ top: '420px', height: '124px' });
    s.panel.height = 100;
    s.surface.afterRender();
    expect(s.scrollTop()).toBe(before);
    expect(s.root.style).toMatchObject({ top: '420px', height: '124px' });
    s.surface.destroy();
    s.paint(200);
    expect(s.scrollTop()).toBe(before);
    expect(s.scroll.style['--rp-integrated-edge']).toBeUndefined();
    expect(s.root.hasClass('rp-stepping')).toBe(false);
  });

  it('yields to manual scrolling instead of pulling the note back', () => {
    const s = setup();
    s.paint();
    s.line.bottom += 120;
    s.surface.afterRender();
    s.paint(50);
    Object.assign(s.scroll, { scrollTop: 10 });
    s.scroll.dispatchEvent({ type: 'scroll' });
    s.paint(50);
    s.paint(200);
    expect(s.scrollTop()).toBe(10);
    expect(s.root.hasClass('rp-stepping')).toBe(false);
    expect(s.root.hasClass('rp-pinned')).toBe(true);
    s.surface.destroy();
  });

  it('uses the final position immediately for reduced motion', () => {
    const s = setup();
    s.motion.matches = false;
    s.paint();
    s.panel.height = 280;
    s.line.bottom += 40;
    s.surface.afterRender();
    expect(s.root.style.top).toBe('420px');
    expect(s.scrollTop()).toBe(532);
    expect(s.root.hasClass('rp-stepping')).toBe(false);
    s.surface.destroy();
  });

  it('resumes the same question after leaving reading mode without showing it in the draft tab', () => {
    const s = setup();
    s.view.getMode = () => 'preview';
    s.events.get('layout-change')!();
    expect(s.surface.available).toBe(false);
    expect(s.home.contains(s.root)).toBe(false);
    s.view.getMode = () => 'source';
    s.events.get('layout-change')!();
    expect(s.surface.available).toBe(true);
    expect(s.dom.contains(s.root)).toBe(true);
    s.surface.destroy();
  });

  it('pins on scroll, detaches on note replacement and releases callbacks on disposal', () => {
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
    expect(s.home.contains(s.root)).toBe(false);
    expect(s.root.hasClass('rp-in-editor')).toBe(false);
    expect(s.surface.answering).toBe(false);
    expect(s.cm.state.doc.toString()).toBe('Start');
    expect(s.disconnect).toHaveBeenCalledOnce();
    s.surface.destroy();
    s.paint();
    expect(s.events.size).toBe(0);
    expect(confirm).not.toHaveBeenCalled();
  });
});
