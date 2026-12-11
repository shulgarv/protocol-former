import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TFile } from 'obsidian';
import type RadiProtocolPlugin from '../../main';
import { clampInlineRunnerPosition, InlineRunnerModal } from '../../views/inline-runner-modal';
import type { InlineRunnerLayout } from '../../settings';
import { I18nService } from '../../i18n';

vi.mock('obsidian');

vi.mock('../../views/snippet-tree-picker', () => ({
  SnippetTreePicker: class {
    async mount(): Promise<void> {}
    unmount(): void {}
  },
}));

type Handler = (event: PointerEvent) => void;

class FakeClassList {
  private readonly classes = new Set<string>();
  constructor(initial?: string) {
    for (const cls of initial?.split(/\s+/).filter(Boolean) ?? []) this.classes.add(cls);
  }
  add(cls: string): void { this.classes.add(cls); }
  remove(cls: string): void { this.classes.delete(cls); }
  contains(cls: string): boolean { return this.classes.has(cls); }
}

class FakeElement {
  children: FakeElement[] = [];
  parentElement: FakeElement | null = null;
  style: Record<string, string> = {};
  classList: FakeClassList;
  listeners = new Map<string, Handler[]>();
  text = '';
  disabled = false;
  value = '';
  checked = false;

  constructor(public tag = 'div', cls?: string, private rect = { width: 360, height: 240 }) {
    this.classList = new FakeClassList(cls);
  }

  createDiv(opts?: { cls?: string; text?: string }): FakeElement {
    return this.createEl('div', opts);
  }

  createEl(tag: string, opts?: { cls?: string; text?: string; attr?: Record<string, string> }): FakeElement {
    const child = new FakeElement(tag, opts?.cls);
    child.parentElement = this;
    child.text = opts?.text ?? '';
    this.children.push(child);
    return child;
  }

  empty(): void { this.children = []; }
  setText(text: string): void { this.text = text; }
  appendText(text: string): void { this.text += text; }
  setAttribute(_name: string, _value: string): void {}
  addClass(cls: string): void { this.classList.add(cls); }
  removeClass(cls: string): void { this.classList.remove(cls); }
  toggleClass(cls: string, on?: boolean): void {
    if (on ?? !this.classList.contains(cls)) this.classList.add(cls);
    else this.classList.remove(cls);
  }
  hasClass(cls: string): boolean { return this.classList.contains(cls); }
  remove(): void {
    if (this.parentElement !== null) {
      this.parentElement.children = this.parentElement.children.filter(child => child !== this);
    }
  }
  querySelector(selector: string): FakeElement | null {
    const cls = selector.startsWith('.') ? selector.slice(1) : selector;
    return this.findByClass(cls);
  }
  private findByClass(cls: string): FakeElement | null {
    if (this.classList.contains(cls)) return this;
    for (const child of this.children) {
      const found = child.findByClass(cls);
      if (found !== null) return found;
    }
    return null;
  }
  addEventListener(type: string, handler: Handler): void {
    const handlers = this.listeners.get(type) ?? [];
    handlers.push(handler);
    this.listeners.set(type, handlers);
  }
  dispatch(type: string, event: Partial<PointerEvent>): void {
    for (const handler of this.listeners.get(type) ?? []) handler(event as PointerEvent);
  }
  getBoundingClientRect(): { width: number; height: number } {
    return this.rect;
  }
}

class FakeDocument {
  body = new FakeElement('body', undefined, { width: 1024, height: 768 });
  documentElement = { clientWidth: 1024, clientHeight: 768 };
  listeners = new Map<string, Handler[]>();
  querySelectorAll(): FakeElement[] { return []; }
  addEventListener(type: string, handler: Handler): void {
    const handlers = this.listeners.get(type) ?? [];
    handlers.push(handler);
    this.listeners.set(type, handlers);
  }
  removeEventListener(type: string, handler: Handler): void {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter(h => h !== handler));
  }
  dispatch(type: string, event: Partial<PointerEvent>): void {
    for (const handler of this.listeners.get(type) ?? []) handler(event as PointerEvent);
  }
}

interface ModalInternals {
  buildContainer: () => void;
  restoreOrDefaultPosition: () => void;
  reclampCurrentPosition: (persist: boolean) => Promise<void>;
  applyInitialLayout: () => void;
  getAppliedLayout: () => InlineRunnerLayout | null;
  close: () => void;
  containerEl: FakeElement | null;
  headerEl: FakeElement | null;
}

// The layout tests supply already-open panels to the cascade lookup.
type TestPlugin = Omit<RadiProtocolPlugin, 'inlineRunners'> & {
  saved: InlineRunnerLayout | null;
  saveSpy: ReturnType<typeof vi.fn>;
  inlineRunners: Set<unknown>;
  getOpenInlineRunners: () => unknown[];
};

function makePlugin(saved: InlineRunnerLayout | null = null): TestPlugin {
  const inlineRunners = new Set<unknown>();
  const plugin = {
    saved,
    saveSpy: vi.fn(async (position: InlineRunnerLayout | null) => {
      plugin.saved = position;
    }),
    settings: { textSeparator: 'newline', snippetFolderPath: '.radiprotocol/snippets', locale: 'ru' },
    getInlineRunnerPosition: () => plugin.saved,
    saveInlineRunnerPosition: (position: InlineRunnerLayout | null) => plugin.saveSpy(position),
    canvasLiveEditor: { getCanvasJSON: () => null },
    canvasParser: { parse: vi.fn() },
    snippetService: { load: vi.fn() },
    saveOutputToNote: vi.fn(),
    insertIntoCurrentNote: vi.fn(),
    // Phase 84 I18N-02: real I18nService so InlineRunnerModal constructor's
    // `this.plugin.i18n.t.bind(this.plugin.i18n)` does not throw.
    i18n: new I18nService('ru'),
    // Phase 85 INLINE-MULTI-01: registry mock — `applyInitialLayout` reads
    // `getOpenInlineRunners()` to drive the cascade-vs-default branch.
    inlineRunners,
    unregisterInlineRunner: (modal: unknown) => { inlineRunners.delete(modal); },
    getOpenInlineRunners: () => Array.from(inlineRunners),
  };
  return plugin as unknown as TestPlugin;
}

function fakeTFile(path: string): TFile {
  return Object.assign(new TFile(), { path, name: path.split('/').pop() ?? path, extension: path.split('.').pop() ?? '', basename: path.replace(/\.md$/, '') });
}

function stubGlobals(): FakeDocument {
  const doc = new FakeDocument();
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', {
    innerWidth: 1024,
    innerHeight: 768,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  });
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} });
  return doc;
}

interface MountOpts {
  saved?: InlineRunnerLayout | null;
  plugin?: TestPlugin;
  canvasPath?: string;
  notePath?: string;
}

function mount(arg: InlineRunnerLayout | null | MountOpts = null): { modal: ModalInternals; plugin: TestPlugin; doc: FakeDocument } {
  // Phase 85 INLINE-MULTI-02: overloaded signature — the legacy form passes a
  // saved layout (or null); the new form passes { plugin, canvasPath, ... } so
  // a single plugin instance can back two modals for cascade tests.
  const opts: MountOpts = (arg !== null && typeof arg === 'object' && ('plugin' in arg || 'saved' in arg || 'canvasPath' in arg || 'notePath' in arg))
    ? arg as MountOpts
    : { saved: arg as InlineRunnerLayout | null };

  const doc = stubGlobals();
  const plugin = opts.plugin ?? makePlugin(opts.saved ?? null);
  const canvasPath = opts.canvasPath ?? 'protocol.canvas';
  const notePath = opts.notePath ?? 'note.md';
  const app = { vault: { getAbstractFileByPath: vi.fn(), read: vi.fn(), modify: vi.fn(), on: vi.fn() }, workspace: { on: vi.fn(), offref: vi.fn(), getActiveFile: vi.fn(() => fakeTFile(notePath)), iterateAllLeaves: vi.fn() } };
  const modal = new InlineRunnerModal(app as never, plugin as unknown as RadiProtocolPlugin, canvasPath, fakeTFile(notePath)) as unknown as ModalInternals;
  modal.buildContainer();
  return { modal, plugin, doc };
}

describe('Phase 60 D-01/D-02 inline runner position persistence', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('opens without saved state at a compact default in the viewport', () => {
    const { modal } = mount(null);
    modal.restoreOrDefaultPosition();

    expect(modal.containerEl?.style.left).toBe('588px');
    expect(modal.containerEl?.style.top).toBe('432px');
    expect(modal.containerEl?.hasClass('rp-inline-runner-applied-position')).toBe(true);
  });

  it('dragging the header updates left/top, clears bottom/right, and saves coordinates', () => {
    const { modal, plugin, doc } = mount(null);
    modal.restoreOrDefaultPosition();

    modal.headerEl?.dispatch('pointerdown', { clientX: 100, clientY: 100 });
    doc.dispatch('pointermove', { clientX: 140, clientY: 125 });
    doc.dispatch('pointerup', { clientX: 140, clientY: 125 });

    expect(modal.containerEl?.style.left).toBe('628px');
    expect(modal.containerEl?.style.top).toBe('457px');
    expect(modal.containerEl?.hasClass('rp-inline-runner-applied-position')).toBe(true);
    expect(plugin.saveSpy).toHaveBeenCalledWith({ left: 628, top: 457, width: 420, height: 320 });
    expect(doc.listeners.get('pointermove')).toHaveLength(0);
  });

  it('reopening after saved coordinates restores them', () => {
    const { modal } = mount({ left: 220, top: 180 });
    modal.restoreOrDefaultPosition();

    expect(modal.containerEl?.style.left).toBe('220px');
    expect(modal.containerEl?.style.top).toBe('180px');
  });

  it('saved coordinates outside the viewport are clamped to visible bounds', () => {
    const clamped = clampInlineRunnerPosition({ left: 5000, top: -200 }, { width: 1024, height: 768 }, { width: 360, height: 240 });
    expect(clamped).toEqual({ left: 864, top: 0 });

    const { modal } = mount({ left: 5000, top: -200 });
    modal.restoreOrDefaultPosition();
    expect(modal.containerEl?.style.left).toBe('864px');
    expect(modal.containerEl?.style.top).toBe('0px');
  });

  it('layout-change re-clamps the visible modal without erasing an in-bounds saved user position', async () => {
    const { modal, plugin } = mount({ left: 920, top: 740 });
    modal.restoreOrDefaultPosition();
    if (modal.containerEl !== null) {
      // eslint-disable-next-line obsidianmd/no-static-styles-assignment -- Phase 77: test fixture forcing pre-condition; production at inline-runner-modal.ts:656-657 uses template literal which is not flagged by the rule
      modal.containerEl.style.left = '920px';
      // eslint-disable-next-line obsidianmd/no-static-styles-assignment -- Phase 77: see comment above
      modal.containerEl.style.top = '740px';
    }

    await modal.reclampCurrentPosition(true);

    expect(modal.containerEl?.style.left).toBe('864px');
    expect(modal.containerEl?.style.top).toBe('728px');
    // Phase 67 D-11: reclamp now persists full layout (position + size).
    // Width/height in the persisted payload come from inline styles; defaults are 420x320.
    expect(plugin.saveSpy).toHaveBeenCalledWith({ left: 864, top: 728, width: 420, height: 320 });
  });
});

// Phase 85 INLINE-MULTI-02: cascade-positioning regression coverage.
// applyInitialLayout() (called from open() before subscriptions) chooses
// between the saved-or-default position and a +24/+24 offset from the most
// recently opened inline runner already in the registry.
describe('Phase 85 INLINE-MULTI-02 cascade positioning', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
  });

  it('(a) first instance — empty registry — uses the saved position', () => {
    const { modal, plugin } = mount({ left: 220, top: 180 });
    expect(plugin.getOpenInlineRunners()).toHaveLength(0);

    modal.applyInitialLayout();

    expect(modal.containerEl?.style.left).toBe('220px');
    expect(modal.containerEl?.style.top).toBe('180px');
  });

  it('(b) second instance — offsets +24/+24 from last opened runner', () => {
    const plugin = makePlugin({ left: 220, top: 180 });
    const { modal: first } = mount({ plugin, canvasPath: 'a.canvas', notePath: 'a.md' });
    first.applyInitialLayout();
    plugin.inlineRunners.add(first);
    expect(first.containerEl?.style.left).toBe('220px');
    expect(first.containerEl?.style.top).toBe('180px');

    const { modal: second } = mount({ plugin, canvasPath: 'b.canvas', notePath: 'b.md' });
    second.applyInitialLayout();

    expect(second.containerEl?.style.left).toBe('244px');
    expect(second.containerEl?.style.top).toBe('204px');
  });

  it('(c) cascade is clamped — second instance cannot go off-screen past viewport bounds', () => {
    const plugin = makePlugin({ left: 864, top: 728 });
    const { modal: first } = mount({ plugin, canvasPath: 'a.canvas', notePath: 'a.md' });
    first.applyInitialLayout();
    plugin.inlineRunners.add(first);
    // Pre-condition: first sits at the maxLeft / maxTop allowed by clampInlineRunnerPosition
    // for a 1024x768 viewport (maxLeft = viewport.width - MIN_VISIBLE_WIDTH=160 = 864;
    // maxTop = viewport.height - MIN_VISIBLE_HEADER_HEIGHT=40 = 728).
    expect(first.containerEl?.style.left).toBe('864px');
    expect(first.containerEl?.style.top).toBe('728px');

    const { modal: second } = mount({ plugin, canvasPath: 'b.canvas', notePath: 'b.md' });
    second.applyInitialLayout();

    // +24/+24 would land at (888, 752); both axes are clamped back to (864, 728).
    expect(second.containerEl?.style.left).toBe('864px');
    expect(second.containerEl?.style.top).toBe('728px');
  });

  it('(d) cascade applies default width/height — does NOT persist to settings', () => {
    const plugin = makePlugin({ left: 200, top: 200, width: 600, height: 500 });
    const { modal: first } = mount({ plugin, canvasPath: 'a.canvas', notePath: 'a.md' });
    first.applyInitialLayout();
    plugin.inlineRunners.add(first);

    const { modal: second } = mount({ plugin, canvasPath: 'b.canvas', notePath: 'b.md' });
    second.applyInitialLayout();

    // Cascade overrides any saved width/height with the defaults.
    expect(second.containerEl?.style.width).toBe('420px');
    expect(second.containerEl?.style.height).toBe('320px');
    // The cascade itself must not call saveInlineRunnerPosition — only drag/resize do.
    expect(plugin.saveSpy).not.toHaveBeenCalled();
  });
});
