import { TFile } from 'obsidian';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ProtocolEditorView, appendEdgeIdToOptionOrder } from '../../views/protocol-editor-view';
import type { ProtocolDocumentV1, ProtocolNodeRecord } from '../../protocol/protocol-document';

// Hoisted so the hoisted obsidian mock factory can write captured Menu items.
const menuCapture = vi.hoisted(() => ({
  items: [] as Array<{ title: string; cb: () => void }>,
  event: null as unknown,
  notices: [] as string[],
}));

// ── Traversable MockEl with closest / querySelector / style.setProperty ──────

interface MockEl {
  tagName: string;
  children: MockEl[];
  parent: MockEl | null;
  _text: string;
  classList: Set<string>;
  _attrs: Record<string, string>;
  _listeners: Map<string, Array<(ev: unknown) => void>>;
  _value: string;
  value: string;
  _placeholder: string;
  _type: string;
  disabled: boolean;
  style: { setProperty: (prop: string, value: string) => void };
  setCssProps: (props: Record<string, string>) => void;
  _cssProps: Record<string, string>;
  createEl: (tag: string, opts?: { text?: string; cls?: string; type?: string; attr?: Record<string, string | number | boolean> }) => MockEl;
  createDiv: (opts?: { cls?: string; text?: string; attr?: Record<string, string | number | boolean> }) => MockEl;
  createSvg: (tag: string, opts?: { cls?: string; attr?: Record<string, string | number | boolean> }) => MockEl;
  appendChild: (child: MockEl) => MockEl;
  empty: () => void;
  setText: (text: string) => void;
  setAttr: (name: string, value: string | number | boolean) => void;
  addClass: (cls: string) => void;
  removeClass: (cls: string) => void;
  hasClass: (cls: string) => boolean;
  setAttribute: (k: string, v: string) => void;
  getAttribute: (k: string) => string | null;
  textContent: string;
  dataset: Record<string, string>;
  getAttr: (name: string) => string | null;
  querySelectorAll: (selector: string) => MockEl[];
  contains: (node: Node | null) => boolean;
  addEventListener: (type: string, handler: (ev: unknown) => void) => void;
  removeEventListener: (type: string, handler: (ev: unknown) => void) => void;
  toggle: (visible: boolean) => void;
  toggleClass: (cls: string, force?: boolean) => void;
  closest: (selector: string) => MockEl | null;
  querySelector: (sel: string) => MockEl | null;
  createSpan: (opts?: { cls?: string; text?: string }) => MockEl;
  isConnected: boolean;
  remove: () => void;
  focus: (opts?: { preventScroll?: boolean }) => void;
  select: () => void;
  toggleAttribute: (name: string, force?: boolean) => void;
  appendText: (text: string) => void;
}

function makeEl(tag = 'div'): MockEl {
  const children: MockEl[] = [];
  const listeners = new Map<string, Array<(ev: unknown) => void>>();
  const classList = new Set<string>();
  const attrs: Record<string, string> = {};
  const el: MockEl = {
    tagName: tag.toUpperCase(),
    children,
    parent: null,
    _text: '',
    classList,
    _attrs: attrs,
    _listeners: listeners,
    _value: '',
    value: '',
    _placeholder: '',
    _type: '',
    disabled: false,
    isConnected: true,
    style: { setProperty() {} },
    _cssProps: {} as Record<string, string>,
    setCssProps(props: Record<string, string>): void {
      for (const [k, v] of Object.entries(props)) el._cssProps[k] = v;
    },
    createEl(subtag: string, opts?: { text?: string; cls?: string; type?: string; attr?: Record<string, string | number | boolean> }): MockEl {
      const child = makeEl(subtag);
      child.parent = el;
      if (opts?.text !== undefined) {
        child._text = opts.text;
        child.value = opts.text;
      }
      if (opts?.cls) {
        for (const c of opts.cls.split(' ').filter(Boolean)) child.classList.add(c);
      }
      if (opts?.type) child._type = opts.type;
      if (opts?.attr) {
        for (const [k, v] of Object.entries(opts.attr)) {
          child._attrs[k] = String(v);
          if (k === 'value') child.value = String(v);
        }
      }
      children.push(child);
      return child;
    },
    createDiv(opts?: { cls?: string; text?: string; attr?: Record<string, string | number | boolean> }): MockEl {
      return el.createEl('div', opts as { text?: string; cls?: string; attr?: Record<string, string | number | boolean> } | undefined);
    },
    createSvg(tag: string, opts?: { cls?: string; attr?: Record<string, string | number | boolean> }): MockEl {
      const child = makeEl(tag);
      child.parent = el;
      if (opts?.cls) for (const c of opts.cls.split(' ').filter(Boolean)) child.classList.add(c);
      if (opts?.attr) for (const [k, v] of Object.entries(opts.attr)) child._attrs[k] = String(v);
      children.push(child);
      return child;
    },
    appendChild(child: MockEl): MockEl {
      child.parent = el;
      children.push(child);
      return child;
    },
    createSpan(opts?: { cls?: string; text?: string }): MockEl {
      return el.createEl('span', opts as { text?: string; cls?: string } | undefined);
    },
    empty(): void { children.length = 0; },
    setText(text: string): void { el._text = text; },
    setAttr(name: string, value: string | number | boolean): void { attrs[name] = String(value); },
    addClass(cls: string): void { classList.add(cls); },
    removeClass(cls: string): void { classList.delete(cls); },
    hasClass(cls: string): boolean { return classList.has(cls); },
    setAttribute(k: string, v: string): void { attrs[k] = v; },
    getAttribute(k: string): string | null { return attrs[k] ?? null; },
    get textContent(): string { return el._text; },
    set textContent(value: string) { el._text = value; },
    dataset: {} as Record<string, string>,
    getAttr(name: string): string | null { return attrs[name] ?? null; },
    querySelectorAll(selector: string): MockEl[] {
      const want = selector.startsWith('.') ? selector.slice(1) : selector;
      const out: MockEl[] = [];
      const visit = (e: MockEl): void => {
        if (e.classList.has(want)) out.push(e);
        for (const c of e.children) visit(c);
      };
      for (const c of children) visit(c);
      return out;
    },
    contains(node: Node | null): boolean {
      let current = node as unknown as MockEl | null;
      while (current !== null) {
        if (current === el) return true;
        current = current.parent ?? null;
      }
      return false;
    },
    addEventListener(type: string, handler: (ev: unknown) => void): void {
      const arr = listeners.get(type) ?? [];
      arr.push(handler);
      listeners.set(type, arr);
    },
    removeEventListener(type: string, handler: (ev: unknown) => void): void {
      const arr = listeners.get(type);
      if (arr) listeners.set(type, arr.filter((h) => h !== handler));
    },
    toggle(visible: boolean): void { el.toggleClass('is-hidden', !visible); },
    toggleClass(cls: string, force?: boolean): void {
      if (force === true) classList.add(cls);
      else if (force === false) classList.delete(cls);
      else if (classList.has(cls)) classList.delete(cls);
      else classList.add(cls);
    },
    closest(selector: string): MockEl | null {
      if (selector.startsWith('.')) {
        const cls = selector.slice(1);
        let cur: MockEl | null = el;
        while (cur !== null) {
          if (cur.classList.has(cls)) return cur;
          cur = cur.parent ?? null;
        }
      }
      return null;
    },
    querySelector(selector: string): MockEl | null {
      const stack: MockEl[] = [el];
      while (stack.length > 0) {
        const cur = stack.pop()!;
        if (selector.startsWith('.')) {
          if (cur.classList.has(selector.slice(1))) return cur;
        }
        for (const child of cur.children) stack.push(child);
      }
      return null;
    },
    focus: vi.fn(),
    select: vi.fn(),
    appendText(text: string): void { el._text += text; },
    toggleAttribute(name: string, force?: boolean): void {
      const enabled = force ?? !attrs[name];
      if (enabled) attrs[name] = '';
      else delete attrs[name];
      if (name === 'disabled') el.disabled = enabled;
    },
    remove(): void {
      const markDisconnected = (node: MockEl): void => {
        node.isConnected = false;
        for (const child of node.children) markDisconnected(child);
      };
      markDisconnected(el);
      if (el.parent) {
        const idx = el.parent.children.indexOf(el);
        if (idx >= 0) el.parent.children.splice(idx, 1);
        el.parent = null;
      }
    },
  };
  return el;
}

function findAllByClass(root: MockEl, cls: string): MockEl[] {
  const results: MockEl[] = [];
  const stack = [root];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur.classList.has(cls)) results.push(cur);
    for (const child of cur.children) stack.push(child);
  }
  return results;
}

function findAllByTag(root: MockEl, tagName: string): MockEl[] {
  const results: MockEl[] = [];
  const normalized = tagName.toUpperCase();
  const stack = [root];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur.tagName === normalized) results.push(cur);
    for (const child of cur.children) stack.push(child);
  }
  return results;
}

function dispatchKeyDown(el: MockEl, key: string, target?: MockEl): void {
  const handlers = el._listeners.get('keydown') ?? [];
  for (const handler of handlers) {
    handler({ key, target: target ?? el, preventDefault: () => {}, stopPropagation: () => {} });
  }
}

function nodeKindsInPicker(root: MockEl): string[] {
  const kinds: string[] = [];
  const stack: MockEl[] = [root];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    const k = cur.getAttribute('data-node-kind');
    if (k !== null) kinds.push(k);
    // Push children in reverse so document order is preserved.
    for (let i = cur.children.length - 1; i >= 0; i--) stack.push(cur.children[i]!);
  }
  return kinds;
}

// ── Mock dom-helpers ───────────────────────────────────────────────────────

vi.mock('../../utils/dom-helpers', () => ({
  createButton: (parent: MockEl, opts: { cls?: string; text?: string; attr?: Record<string, string | number | boolean> } = {}): MockEl => {
    return parent.createEl('button', { cls: opts.cls, text: opts.text, attr: opts.attr });
  },
  createInput: (parent: MockEl, opts: { cls?: string; type?: string; placeholder?: string; value?: string; attr?: Record<string, string | number | boolean> } = {}): MockEl => {
    const input = parent.createEl('input', {
      cls: opts.cls,
      type: opts.type,
      attr: { ...opts.attr ?? {}, ...(opts.placeholder ? { placeholder: opts.placeholder } : {}) },
    });
    input._value = opts.value ?? '';
    input.value = opts.value ?? '';
    input._placeholder = opts.placeholder ?? '';
    input._type = opts.type ?? 'text';
    return input;
  },
}));

// ── Mock obsidian ──────────────────────────────────────────────────────────

vi.mock('obsidian', () => ({
  ItemView: class {
    leaf = {};
    containerEl = makeEl('div');
    contentEl = makeEl('div');
    constructor() {}
    getViewType() { return ''; }
    getDisplayText() { return ''; }
    getIcon() { return ''; }
    onOpen() {}
    onClose() {}
    registerDomEvent() {}
  },
  Modal: class {
    contentEl = makeEl('div');
    title = '';
    setTitle(title: string): void { this.title = title; }
    open(): void { this.onOpen(); }
    close(): void { this.onClose(); }
    onOpen(): void {}
    onClose(): void {}
  },
  WorkspaceLeaf: class {},
  Notice: class { constructor(message: string) { menuCapture.notices.push(message); } },
  setIcon: () => {},
  Menu: class {
    items: Array<{ title: string; cb: () => void }> = [];
    addItem(cb: (item: { setTitle: (t: string) => any; setIcon: (i: string) => any; onClick: (c: () => void) => any }) => void): this {
      const state: { title: string; cb: () => void } = { title: '', cb: () => {} };
      const api = {
        setTitle: (t: string) => { state.title = t; return api; },
        setIcon: (_i: string) => api,
        onClick: (c: () => void) => { state.cb = c; return api; },
      };
      cb(api);
      this.items.push(state);
      menuCapture.items = this.items;
      return this;
    }
    showAtMouseEvent(ev: unknown): void { menuCapture.event = ev; }
  },
  App: class {},
  TFile: class { path = ''; extension = ''; basename = ''; constructor(p = '') { this.path = p; } },
}));;

// ── Mock SnippetTreePicker (imported by protocol-editor-view) ────────────────
const pickerSpies = vi.hoisted(() => ({
  ctor: vi.fn(),
  mount: vi.fn(),
  unmount: vi.fn(),
  instances: [] as Array<{ options: any }>,
}));

vi.mock('../../views/snippet-tree-picker', () => ({
  SnippetTreePicker: class {
    constructor(options: any) {
      pickerSpies.ctor(options);
      pickerSpies.instances.push({ options });
    }
    mount() { pickerSpies.mount(); return Promise.resolve(); }
    unmount() { pickerSpies.unmount(); }
  },
}));

// ── Mock plugin i18n ───────────────────────────────────────────────────────

const t = (key: string, _params?: Record<string, string>): string => {
  const map: Record<string, string> = {
    'protocolEditor.displayText': 'Protocol editor',
    'protocolEditor.untyped': 'untyped',
    'protocolEditor.inputPortLabel': 'Input port',
    'protocolEditor.outputPortLabel': 'Output port',
    'protocolEditor.resizeNodeLabel': 'Resize node',
    'protocolEditor.editNode': 'Edit Node',
    'protocolEditor.close': 'Close',
    'protocolEditor.kindLabel': 'Kind',
    'protocolEditor.save': 'Save',
    'protocolEditor.cancel': 'Cancel',
    'protocolEditor.unsavedNodeTitle': 'Save changes to this node?',
    'protocolEditor.discardNode': 'Discard',
    'protocolEditor.delete': 'Delete',
    'protocolEditor.nodeKind.start': 'Start',
    'protocolEditor.nodeKind.question': 'Question',
    'protocolEditor.nodeKind.answer': 'Answer',
    'protocolEditor.nodeKind.text-block': 'Text block',
    'protocolEditor.nodeKind.snippet': 'Snippet',
    'protocolEditor.questionTextLabel': 'Question text',
    'protocolEditor.addAnswer': 'Add answer',
    'protocolEditor.advanced': 'Advanced',
    'protocolEditor.answerTextLabel': 'Answer text',
    'protocolEditor.convertAnswer': 'Save as regular answer',
    'protocolEditor.legacyAnswerHelp': 'Legacy answer',
    'protocolEditor.loopToggleLabel': 'Loop',
    'protocolEditor.loopBadgeAriaLabel': 'Loop question',
    'protocolEditor.freeTextBadgeAriaLabel': 'Free-text answer',
    'protocolEditor.startPointCustomLabelLabel': 'Custom label for the “start from node” picker',
    'protocolEditor.startPointCustomLabelPlaceholder': 'Leave empty to use the node\'s own label',
    'protocolEditor.contentLabel': 'Content',
    'protocolEditor.snippetSeparatorLabel': 'Separator',
    'protocolEditor.noNodes': 'No nodes',
    'protocolEditor.snippetNodeLabelLabel': 'Snippet label',
    'protocolEditor.startPointEnabledLabel': 'Start point',
    'selfCheck.title': 'Self-check',
    'protocolEditor.conclusionDraftTitle': 'Conclusion draft preset',
    'protocolEditor.conclusionDraftLabel': 'Draft items (one per line)',
    'protocolEditor.conclusionDraftHelp': 'These lines prefill the Runner conclusion draft.',
    'protocolEditor.conclusionDraftPlaceholder': 'One draft item per line',
    'protocolEditor.toggleMinimap': 'Minimap',
    'protocolEditor.autoLayout': 'Auto layout',
    'protocolEditor.scenarioMode': 'Builder',
    'protocolEditor.autoLayoutVertical': 'Vertical layout',
    'protocolEditor.autoLayoutHorizontal': 'Horizontal layout',
    'protocolEditor.noEditableFields': 'No editable fields',
    'protocolEditor.openPickerPlaceholder': 'Open…',
    'protocolEditor.edgeFromLabel': 'From',
    'protocolEditor.edgeToLabel': 'To',
    'protocolEditor.edgeLabelLabel': 'Label',
    'protocolEditor.edgeLabelPlaceholder': 'Label',
    'protocolEditor.answerButtonLabelLabel': 'Answer label',
    'protocolEditor.snippetTargetLabel': 'Snippet target',
    'protocolEditor.browseSnippetTarget': 'Browse',
    'protocolEditor.browseSnippetTargetTitle': 'Browse snippet target',
    'protocolEditor.noSnippetTarget': 'No target',
    'protocolEditor.snippetTargetHelp': 'Choose a folder or snippet',
    'protocolEditor.snippetFolderTarget': 'Folder',
    'protocolEditor.snippetFileTarget': 'Snippet',
    'protocolEditor.snippetFolderPlaceholder': 'Folder',
    'protocolEditor.snippetFilePlaceholder': 'File',
    'protocolEditor.clearSnippetTarget': 'Clear',
    'protocolEditor.chooseNodeType': 'Choose node type',
    'protocolEditor.overview': 'Overview',
    'protocolEditor.overviewSearchPlaceholder': 'Find a node…',
    'protocolEditor.overviewFitAll': 'Show all',
    'protocolEditor.overviewNoMatches': 'No matching nodes',
    'protocolEditor.useGlobalSeparator': 'Use global',
    'settings.newline': 'Newline',
    'settings.space': 'Space',
    'protocolEditor.edgeLabelHelp': 'Shown beside the edge',
    'protocolEditor.loopExitLabel': 'Loop exit',
    'protocolEditor.deleteEdgeLabel': 'Delete edge',
    'protocolEditor.edgeSaved': 'Edge saved',
    'protocolEditor.deleteNodeConfirm': 'Delete this node?',
    'protocolEditor.confirmDelete': 'Confirm delete',
    'protocolEditor.nodeDeleted': 'Node deleted',
  };
  return map[key] ?? key;
};

// ── Test helper: create a minimally-wired view ──────────────────────────────

function createTestView(): { view: ProtocolEditorView; surfaceEl: MockEl; openEditModalCalls: ProtocolNodeRecord[] } {
  const openEditModalCalls: ProtocolNodeRecord[] = [];

  const mockPlugin = {
    i18n: { t },
    settings: { snippetFolderPath: '.radiprotocol/snippets' },
    protocolDocumentStore: {},
  } as any;

  const leaf = {} as any;
  const view = new ProtocolEditorView(leaf, mockPlugin);

  (view as any).openEditModal = (node: ProtocolNodeRecord) => openEditModalCalls.push(node);

  const surfaceEl = makeEl('div');
  const svgEl = makeEl('svg');
  const viewportEl = makeEl('div');
  const rootEl = makeEl('div');

  (view as any).surfaceEl = surfaceEl;
  (view as any).svgEl = svgEl;
  (view as any).viewportEl = viewportEl;
  (view as any).rootEl = rootEl;
  (view as any).protocolPath = 'test.rp.json';
  (view as any).zoom = 1;

  const doc: ProtocolDocumentV1 = {
    schema: 'radiprotocol.protocol',
    version: 1,
    id: 'test-doc',
    title: 'Test Protocol',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    nodes: [
      {
        id: 'node-1',
        kind: 'question',
        x: 100,
        y: 100,
        width: 200,
        height: 80,
        text: 'Where is the pain?',
        fields: { questionText: 'Where is the pain?' },
      },
    ],
    edges: [],
  };
  (view as any).doc = doc;

  return { view, surfaceEl, openEditModalCalls };
}

// Helper: create a view with a start node that has no explicit text label
function createStartNodeView(): { view: ProtocolEditorView; surfaceEl: MockEl } {
  const mockPlugin = {
    i18n: { t },
    settings: { snippetFolderPath: '.radiprotocol/snippets' },
    protocolDocumentStore: {},
  } as any;

  const leaf = {} as any;
  const view = new ProtocolEditorView(leaf, mockPlugin);

  const surfaceEl = makeEl('div');
  const svgEl = makeEl('svg');
  const viewportEl = makeEl('div');
  const rootEl = makeEl('div');

  (view as any).surfaceEl = surfaceEl;
  (view as any).svgEl = svgEl;
  (view as any).viewportEl = viewportEl;
  (view as any).rootEl = rootEl;
  (view as any).protocolPath = 'test.rp.json';
  (view as any).zoom = 1;

  const doc: ProtocolDocumentV1 = {
    schema: 'radiprotocol.protocol',
    version: 1,
    id: 'test-doc',
    title: 'Test Protocol',
    createdAt: '2025-01-01T00:00:00Z',
    updatedAt: '2025-01-01T00:00:00Z',
    nodes: [
      {
        id: 'node-start',
        kind: 'start',
        x: 100,
        y: 100,
        width: 160,
        height: 60,
        text: undefined as any,
        fields: {},
      },
    ],
    edges: [],
  };
  (view as any).doc = doc;

  return { view, surfaceEl };
}

// ── Tests ───────────────────────────────────────────────────────────────────

describe('ProtocolEditorView: node keyboard activation', () => {
  it('opens edit modal on keydown Enter', () => {
    const { view, surfaceEl, openEditModalCalls } = createTestView();
    (view as any).renderDocument();

    const nodes = findAllByClass(surfaceEl, 'rp-protocol-editor-node');
    expect(nodes.length).toBeGreaterThanOrEqual(1);

    dispatchKeyDown(nodes[0]!, 'Enter');
    expect(openEditModalCalls.length).toBe(1);
    expect(openEditModalCalls[0]!.id).toBe('node-1');
  });

  it('opens edit modal on keydown Space', () => {
    const { view, surfaceEl, openEditModalCalls } = createTestView();
    (view as any).renderDocument();

    const nodes = findAllByClass(surfaceEl, 'rp-protocol-editor-node');
    dispatchKeyDown(nodes[0]!, ' ');

    expect(openEditModalCalls.length).toBe(1);
    expect(openEditModalCalls[0]!.id).toBe('node-1');
  });

  it('does not open edit modal when keydown originates from a port element', () => {
    const { view, surfaceEl, openEditModalCalls } = createTestView();
    (view as any).renderDocument();

    const nodes = findAllByClass(surfaceEl, 'rp-protocol-editor-node');
    const ports = findAllByClass(surfaceEl, 'rp-protocol-editor-port');
    expect(ports.length).toBeGreaterThanOrEqual(1);

    dispatchKeyDown(nodes[0]!, 'Enter', ports[0]!);
    expect(openEditModalCalls.length).toBe(0);
  });

  it('does not open edit modal for unrelated keys', () => {
    const { view, surfaceEl, openEditModalCalls } = createTestView();
    (view as any).renderDocument();

    const nodes = findAllByClass(surfaceEl, 'rp-protocol-editor-node');
    dispatchKeyDown(nodes[0]!, 'Tab');
    dispatchKeyDown(nodes[0]!, 'Escape');
    dispatchKeyDown(nodes[0]!, 'a');

    expect(openEditModalCalls.length).toBe(0);
  });

  it('renders node with tabindex=0 for keyboard focus', () => {
    const { view, surfaceEl } = createTestView();
    (view as any).renderDocument();

    const nodes = findAllByClass(surfaceEl, 'rp-protocol-editor-node');
    expect(nodes[0]!._attrs['tabindex']).toBe('0');
  });

  it('renders node with role=group', () => {
    const { view, surfaceEl } = createTestView();
    (view as any).renderDocument();

    const nodes = findAllByClass(surfaceEl, 'rp-protocol-editor-node');
    expect(nodes[0]!._attrs['role']).toBe('group');
  });

  it('renders node with aria-label from node title', () => {
    const { view, surfaceEl } = createTestView();
    (view as any).renderDocument();

    const nodes = findAllByClass(surfaceEl, 'rp-protocol-editor-node');
    expect(nodes[0]!._attrs['aria-label']).toBe('Where is the pain?');
  });

  it('start node without explicit text does not render the default i18n key as label', () => {
    const { view, surfaceEl } = createStartNodeView();
    (view as any).renderDocument();

    const nodes = findAllByClass(surfaceEl, 'rp-protocol-editor-node');
    expect(nodes.length).toBe(1);
    const titles = findAllByClass(nodes[0]!, 'rp-protocol-editor-node-title');
    expect(titles.length).toBe(0);
    const kinds = findAllByClass(nodes[0]!, 'rp-protocol-editor-node-kind');
    expect(kinds.length).toBe(1);
    expect(kinds[0]!._text).toBe('Start');
    expect(nodes[0]!._attrs['aria-label']).toBe('Start');
  });

  it('renders a compact header with a kind dot and no duplicate kind text for titled nodes', () => {
    const { view, surfaceEl } = createTestView();
    (view as any).renderDocument();

    const nodes = findAllByClass(surfaceEl, 'rp-protocol-editor-node');
    expect(findAllByClass(nodes[0]!, 'rp-protocol-editor-node-kind')).toHaveLength(0);
    const heads = findAllByClass(nodes[0]!, 'rp-protocol-editor-node-head');
    expect(heads).toHaveLength(1);
    expect(findAllByClass(heads[0]!, 'rp-protocol-editor-node-dot')).toHaveLength(1);
    expect(findAllByClass(nodes[0]!, 'rp-protocol-editor-node-title')[0]!._text).toBe('Where is the pain?');
  });
});

describe('ProtocolEditorView: floating action button aria-labels', () => {
  let savedWindow: unknown;
  let savedRAF: unknown;
  beforeEach(() => {
    savedWindow = (globalThis as any).window;
    savedRAF = (globalThis as any).requestAnimationFrame;
    (globalThis as any).window = globalThis;
    (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) => { cb(0); return 0; };
  });
  afterEach(() => {
    (globalThis as any).window = savedWindow;
    (globalThis as any).requestAnimationFrame = savedRAF;
  });

  function createShellView(): { view: ProtocolEditorView; rootEl: MockEl } {
    const mockPlugin = {
      i18n: { t },
      settings: { snippetFolderPath: '.radiprotocol/snippets' },
      protocolDocumentStore: {},
    } as any;

    const leaf = {} as any;
    const view = new ProtocolEditorView(leaf, mockPlugin);

    const containerEl = makeEl('div');
    containerEl.createDiv({ cls: 'nav-region' });
    const contentArea = containerEl.createDiv({ cls: 'content-area' });
    (view as any).containerEl = containerEl;

    const doc: ProtocolDocumentV1 = {
      schema: 'radiprotocol.protocol',
      version: 1,
      id: 'test-doc',
      title: 'Test Protocol',
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
      nodes: [],
      edges: [],
    };
    (view as any).doc = doc;
    (view as any).protocolPath = 'test.rp.json';
    (view as any).zoom = 1;

    (view as any).renderShell();
    const rootEl = contentArea.children.find((c: MockEl) => c.classList.has('rp-protocol-editor'))!;
    return { view, rootEl };
  }

  it('switches the builder projection without rewriting the document', () => {
    const { view, rootEl } = createShellView();
    const toggle = findAllByTag(rootEl, 'button').find(button => button._attrs['aria-label'] === 'Builder')!;
    const before = structuredClone((view as any).doc);
    expect(toggle._attrs['aria-pressed']).toBe('false');
    for (const pressed of [true, false]) {
      for (const handler of toggle._listeners.get('click') ?? []) handler({ target: toggle });
      expect(toggle._attrs['aria-pressed']).toBe(String(pressed));
      expect((view as any).scenarioMode).toBe(pressed);
      expect((view as any).doc).toEqual(before);
    }
  });

  it('self-check floating button has localized aria-label', () => {
    const { rootEl } = createShellView();
    const workspace = rootEl.children.find((c: MockEl) => c.classList.has('rp-protocol-editor-workspace'))!;
    const floatingActions = workspace.children.find((c: MockEl) => c.classList.has('rp-protocol-editor-floating-actions'))!;
    const buttons = floatingActions.children.filter((c: MockEl) => c.tagName === 'BUTTON');
    const selfCheckBtn = buttons.find((b: MockEl) => b._attrs['aria-label'] === 'Self-check')!;
    expect(selfCheckBtn._attrs['aria-label']).toBe('Self-check');
  });

  it('keeps self-check open on failed save and retries with trimmed items', async () => {
    const { view } = createShellView();
    const doc = (view as any).doc as ProtocolDocumentV1;
    doc.selfCheckEnabled = true;
    doc.selfCheckItems = ['  Item  '];
    const update = vi.spyOn((view as any).documentOwner, 'update')
      .mockRejectedValueOnce(new Error('synthetic failure'))
      .mockImplementationOnce(async (_lease, mutate) => (mutate as (doc: ProtocolDocumentV1) => ProtocolDocumentV1)(doc));
    const backdrop = makeEl('div');
    const savedDocument = (globalThis as any).document;
    (globalThis as any).document = { body: { createDiv: () => backdrop } };
    try {
      (view as any).openSelfCheckModal();
      const save = findAllByTag(backdrop, 'button').find(button => button._text === 'Save')!;
      const click = () => { for (const handler of save._listeners.get('click') ?? []) handler({}); };
      const before = menuCapture.notices.length;
      click();
      await vi.waitFor(() => expect(menuCapture.notices[before]).toBe('protocolEditor.saveFailed'));
      expect(backdrop.isConnected).toBe(true);
      expect(doc.selfCheckItems).toEqual(['  Item  ']);
      click();
      await vi.waitFor(() => expect(backdrop.isConnected).toBe(false));
      expect(update).toHaveBeenCalledTimes(2);
      expect((view as any).doc.selfCheckItems).toEqual(['Item']);
    } finally {
      (globalThis as any).document = savedDocument;
    }
  });

  it('keeps edits made during preset save and cancels pending writes on teardown', async () => {
    const { view } = createShellView();
    const owner = (view as any).documentOwner;
    const update = vi.spyOn(owner, 'update').mockImplementation(async (_lease, mutate) =>
      (mutate as (doc: ProtocolDocumentV1) => ProtocolDocumentV1)((view as any).doc));
    const backdrop = makeEl('div');
    const savedDocument = (globalThis as any).document;
    (globalThis as any).document = { body: { createDiv: () => backdrop } };
    vi.useFakeTimers();
    try {
      (view as any).openConclusionDraftModal();
      const textarea = findAllByTag(backdrop, 'textarea')[0]!;
      const input = (value: string) => {
        textarea.value = value;
        for (const handler of textarea._listeners.get('input') ?? []) handler({});
      };
      const save = findAllByTag(backdrop, 'button').find(button => button._text === 'Save')!;
      input('First');
      for (const handler of save._listeners.get('click') ?? []) handler({});
      input('Second');
      await vi.advanceTimersByTimeAsync(400);
      expect(backdrop.isConnected).toBe(true);
      expect((view as any).doc.conclusionDraftItems).toEqual(['Second']);
      input('Pending');
      owner.close();
      await vi.advanceTimersByTimeAsync(400);
      expect(backdrop.isConnected).toBe(false);
      expect(update).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
      (globalThis as any).document = savedDocument;
    }
  });

  it('conclusion draft floating button has localized aria-label', () => {
    const { rootEl } = createShellView();
    const workspace = rootEl.children.find((c: MockEl) => c.classList.has('rp-protocol-editor-workspace'))!;
    const floatingActions = workspace.children.find((c: MockEl) => c.classList.has('rp-protocol-editor-floating-actions'))!;
    const buttons = floatingActions.children.filter((c: MockEl) => c.tagName === 'BUTTON');
    const draftBtn = buttons.find((b: MockEl) => b._attrs['aria-label'] === 'Conclusion draft preset')!;
    expect(draftBtn._attrs['aria-label']).toBe('Conclusion draft preset');
  });

  it.each([false, true])('conclusion draft modal saves trimmed lines and named empty blocks (structured: %s)', async structured => {
    const { view } = createShellView();
    const doc = (view as any).doc as ProtocolDocumentV1;
    const updates: ProtocolDocumentV1[] = [];
    (view as any).documentOwner = {
      capture: () => ({ path: 'test.rp.json', generation: 1 }),
      isCurrent: () => true,
      update: async (_lease: unknown, mutate: (existing: ProtocolDocumentV1) => ProtocolDocumentV1) => {
        const updated = mutate(doc);
        updates.push(updated);
        return updated;
      },
      own: (_lease: unknown, dispose: () => void) => dispose,
    };
    const backdrop = makeEl('div');
    const savedDocument = (globalThis as any).document;
    (globalThis as any).document = { body: { createDiv: () => backdrop }, activeElement: null };
    try {
      (view as any).openConclusionDraftModal();
      const textarea = findAllByTag(backdrop, 'textarea')[0]!;
      expect(textarea).toBeDefined();
      textarea.value = '  Alpha  \n\n Beta ';
      for (const handler of textarea._listeners.get('input') ?? []) handler({});
      if (structured) {
        const add = findAllByClass(backdrop, 'rp-draft-add-block')[0]!;
        for (const handler of add._listeners.get('click') ?? []) handler({});
        const titles = findAllByClass(backdrop, 'rp-draft-sections')[0]!.children
          .map(section => findAllByClass(section, 'rp-draft-title')[0]!);
        expect(titles).toHaveLength(2);
        titles.forEach((title, index) => {
          title.value = index ? 'Next:' : 'Result:';
          for (const handler of title._listeners.get('input') ?? []) handler({});
        });
      }

      const saveBtn = findAllByTag(backdrop, 'button').find((b) => b._text === 'Save')!;
      for (const handler of saveBtn._listeners.get('click') ?? []) handler({});
      await Promise.resolve();
      await Promise.resolve();
      await Promise.resolve();

      expect(updates).toHaveLength(1);
      if (structured) {
        expect(updates[0]!.conclusionDraftBlocks).toEqual([
          { title: 'Result:', items: ['Alpha', 'Beta'] }, { title: 'Next:', items: [] },
        ]);
        expect(updates[0]!.conclusionDraftItems).toBeUndefined();
        expect((view as any).doc.conclusionDraftBlocks).toEqual(updates[0]!.conclusionDraftBlocks);
      } else {
        expect(updates[0]!.conclusionDraftItems).toEqual(['Alpha', 'Beta']);
        expect((view as any).doc.conclusionDraftItems).toEqual(['Alpha', 'Beta']);
      }
      expect(backdrop.isConnected).toBe(false);
    } finally {
      (globalThis as any).document = savedDocument;
    }
  });

  it('overview floating button has localized aria-label', () => {
    const { rootEl } = createShellView();
    const workspace = rootEl.children.find((c: MockEl) => c.classList.has('rp-protocol-editor-workspace'))!;
    const floatingActions = workspace.children.find((c: MockEl) => c.classList.has('rp-protocol-editor-floating-actions'))!;
    const buttons = floatingActions.children.filter((c: MockEl) => c.tagName === 'BUTTON');
    const overviewBtn = buttons.find((b: MockEl) => b._attrs['aria-label'] === 'Overview')!;
    expect(overviewBtn._attrs['aria-label']).toBe('Overview');
  });

  it('auto-layout floating button opens a Menu with TB/LR items', () => {
    const { view, rootEl } = createShellView();
    const workspace = rootEl.children.find((c: MockEl) => c.classList.has('rp-protocol-editor-workspace'))!;
    const floatingActions = workspace.children.find((c: MockEl) => c.classList.has('rp-protocol-editor-floating-actions'))!;
    const buttons = floatingActions.children.filter((c: MockEl) => c.tagName === 'BUTTON');
    // Exactly one consolidated auto-layout trigger; neither direction is its own button.
    const layoutBtn = buttons.find((b: MockEl) => b._attrs['aria-label'] === 'Auto layout')!;
    expect(layoutBtn._attrs['aria-label']).toBe('Auto layout');
    // Exactly one consolidated auto-layout trigger; neither direction is its own button.
    expect(buttons.filter((b: MockEl) => b._attrs['aria-label'] === 'Auto layout')).toHaveLength(1);
    expect(buttons.filter((b: MockEl) => b._attrs['aria-label'] === 'Vertical layout' || b._attrs['aria-label'] === 'Horizontal layout')).toHaveLength(0);
    // Clicking it opens a Menu positioned at the click event with two items.
    menuCapture.items = [];
    menuCapture.event = null;
    const clickEvent = { preventDefault: () => {}, stopPropagation: () => {} };
    const handlers = layoutBtn._listeners.get('click') ?? [];
    for (const handler of handlers) handler(clickEvent);
    expect(menuCapture.event).toBe(clickEvent);
    expect(menuCapture.items).toHaveLength(2);
    expect(menuCapture.items.map((i) => i.title)).toEqual(['Vertical layout', 'Horizontal layout']);
    // Item callbacks preserve the existing TB/LR mapping into autoLayoutNodes.
    const spy = vi.spyOn(view as any, 'autoLayoutNodes');
    menuCapture.items[0]!.cb();
    menuCapture.items[1]!.cb();
    expect(spy).toHaveBeenNthCalledWith(1, 'TB');
    expect(spy).toHaveBeenNthCalledWith(2, 'LR');
  });

  function prepareOverview() {
    const { view, rootEl } = createShellView();
    const doc = (view as any).doc as ProtocolDocumentV1;
    doc.nodes = [
      { id: 'q1', kind: 'question', x: 100, y: 100, width: 200, height: 80, text: 'Where is the pain?', fields: { questionText: 'Where is the pain?' } },
      { id: 'a1', kind: 'answer', x: 600, y: 100, width: 200, height: 80, text: 'Left side', fields: { answerText: 'Left side' } },
    ];
    const viewport = Object.assign(rootEl.querySelector('.rp-protocol-editor-viewport')!, {
      clientWidth: 800, clientHeight: 600, scrollLeft: 0, scrollTop: 0,
    });
    (view as any).renderDocument();
    const button = findAllByTag(rootEl, 'button').find(b => b._attrs['aria-label'] === 'Overview')!;
    return { view, rootEl, viewport, button };
  }

  function clickElement(element: MockEl): void {
    for (const handler of element._listeners.get('click') ?? []) handler({ target: element, preventDefault() {}, stopPropagation() {} });
  }

  it('opens the overview popover with show-all and visible nodes, filters by text, and closes on Escape', () => {
    const savedDocument = (globalThis as any).document;
    const savedHTMLElement = (globalThis as any).HTMLElement;
    (globalThis as any).document = { activeElement: null };
    (globalThis as any).HTMLElement = class HTMLElement {};
    try {
      const { view, rootEl, button } = prepareOverview();
      clickElement(button);
      const popover = rootEl.querySelector('.rp-protocol-editor-overview')!;
      expect(popover).toBeDefined();
      const items = popover.querySelectorAll('.rp-protocol-editor-overview-item');
      expect(items).toHaveLength(3);
      expect(items[0]!._text).toBe('Show all');
      expect(findAllByClass(items[1]!, 'rp-protocol-editor-overview-node-title')[0]!._text).toBe('Where is the pain?');
      expect(findAllByClass(items[1]!, 'rp-protocol-editor-overview-node-kind')[0]!._text).toBe('Question');
      expect(findAllByClass(items[2]!, 'rp-protocol-editor-overview-node-title')[0]!._text).toBe('Left side');

      const search = findAllByTag(popover, 'input')[0]!;
      search.value = 'left';
      for (const handler of search._listeners.get('input') ?? []) handler({ target: search });
      const filtered = popover.querySelectorAll('.rp-protocol-editor-overview-item');
      expect(filtered).toHaveLength(1);
      expect(findAllByClass(filtered[0]!, 'rp-protocol-editor-overview-node-title')[0]!._text).toBe('Left side');

      search.value = 'zzzz';
      for (const handler of search._listeners.get('input') ?? []) handler({ target: search });
      expect(popover.querySelectorAll('.rp-protocol-editor-overview-item')).toHaveLength(0);
      expect(popover.querySelector('.rp-protocol-editor-overview-empty')!._text).toBe('No matching nodes');

      dispatchKeyDown(popover, 'Escape');
      expect(rootEl.querySelector('.rp-protocol-editor-overview')).toBeNull();
      (view as any).clearTransientTimers();
    } finally {
      (globalThis as any).document = savedDocument;
      (globalThis as any).HTMLElement = savedHTMLElement;
    }
  });

  it('jumps to an overview node, centers it at the current zoom, flashes it and closes the popover', () => {
    const savedDocument = (globalThis as any).document;
    const savedHTMLElement = (globalThis as any).HTMLElement;
    (globalThis as any).document = { activeElement: null };
    (globalThis as any).HTMLElement = class HTMLElement {};
    try {
      const { view, rootEl, viewport, button } = prepareOverview();
      const save = vi.spyOn(view as any, 'scheduleViewportSave').mockImplementation(() => {});
      clickElement(button);
      const popover = rootEl.querySelector('.rp-protocol-editor-overview')!;
      const items = popover.querySelectorAll('.rp-protocol-editor-overview-item');
      clickElement(items[1]!);
      // q1 center world (200, 140) → surface (15200, 12140) minus half of 800×600.
      expect(viewport).toMatchObject({ scrollLeft: 14800, scrollTop: 11840 });
      const located = (view as any).nodeElementById.get('q1') as MockEl;
      expect(located.hasClass('rp-node-located')).toBe(true);
      expect(save).toHaveBeenCalledTimes(1);
      expect(rootEl.querySelector('.rp-protocol-editor-overview')).toBeNull();
      (view as any).clearTransientTimers();
      expect(located.hasClass('rp-node-located')).toBe(false);
    } finally {
      (globalThis as any).document = savedDocument;
      (globalThis as any).HTMLElement = savedHTMLElement;
    }
  });

  it('show-all fits the visible graph into the viewport and flashes the zoom pill', () => {
    const savedDocument = (globalThis as any).document;
    const savedHTMLElement = (globalThis as any).HTMLElement;
    (globalThis as any).document = { activeElement: null };
    (globalThis as any).HTMLElement = class HTMLElement {};
    try {
      const { view, rootEl, viewport, button } = prepareOverview();
      Object.assign(viewport, { clientWidth: 400, clientHeight: 300 });
      clickElement(button);
      const popover = rootEl.querySelector('.rp-protocol-editor-overview')!;
      const fit = popover.querySelectorAll('.rp-protocol-editor-overview-item')[0]!;
      clickElement(fit);
      const usableWidth = 400 - 48 * 2;
      const expectedZoom = usableWidth / 700;
      expect((view as any).zoom).toBeCloseTo(expectedZoom, 5);
      expect(viewport.scrollLeft).toBeGreaterThan(0);
      const pill = rootEl.querySelector('.rp-protocol-editor-zoom-pill')!;
      expect(pill._text).toBe(`${Math.round(expectedZoom * 100)}%`);
      expect(pill.hasClass('is-visible')).toBe(true);
      (view as any).clearPendingViewportSave();
      (view as any).clearTransientTimers();
    } finally {
      (globalThis as any).document = savedDocument;
      (globalThis as any).HTMLElement = savedHTMLElement;
    }
  });

  it('auto-fits when a freshly opened protocol has no saved viewport, but keeps a saved one', () => {
    const savedDocument = (globalThis as any).document;
    const savedHTMLElement = (globalThis as any).HTMLElement;
    (globalThis as any).document = { activeElement: null };
    (globalThis as any).HTMLElement = class HTMLElement {};
    try {
      const { view, rootEl } = createShellView();
      const viewport = Object.assign(rootEl.querySelector('.rp-protocol-editor-viewport')!, { clientWidth: 400, clientHeight: 300 });
      const doc = (view as any).doc as ProtocolDocumentV1;
      doc.nodes = [
        { id: 'a', kind: 'question', x: 0, y: 0, width: 200, height: 80, fields: {} },
        { id: 'b', kind: 'answer', x: 2000, y: 0, width: 200, height: 80, fields: {} },
      ];
      delete doc.viewport;
      (view as any).restoreViewportState();
      expect((view as any).zoom).toBeCloseTo((400 - 96) / 2200, 5);
      expect((viewport as any).scrollLeft).toBeGreaterThan(0);

      (view as any).zoom = 1;
      doc.viewport = { x: 99, y: 88, zoom: 1 };
      (view as any).restoreViewportState();
      expect((viewport as any).scrollLeft).toBe(99 + 15000);
      expect((viewport as any).scrollTop).toBe(88 + 12000);
      (view as any).clearTransientTimers();
    } finally {
      (globalThis as any).document = savedDocument;
      (globalThis as any).HTMLElement = savedHTMLElement;
    }
  });

  it('keeps the cursor over the same canvas point on modified wheel events only', () => {
    const { view, rootEl } = createShellView();
    const viewport = Object.assign(rootEl.querySelector('.rp-protocol-editor-viewport')!, {
      scrollLeft: 400, scrollTop: 200, getBoundingClientRect: () => ({ left: 10, top: 20 }),
    });
    const save = vi.spyOn(view as any, 'scheduleViewportSave').mockImplementation(() => {});
    const preventDefault = vi.fn();
    const wheel = (ctrlKey: boolean) => {
      for (const handler of viewport._listeners.get('wheel') ?? []) {
        handler({ clientX: 110, clientY: 70, deltaY: -1, ctrlKey, preventDefault });
      }
    };
    wheel(false);
    expect(preventDefault).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    wheel(true);
    const zoom = (view as any).zoom as number;
    expect(zoom).toBeGreaterThan(1);
    expect((viewport.scrollLeft + 100) / zoom).toBeCloseTo(500);
    expect((viewport.scrollTop + 50) / zoom).toBeCloseTo(250);
    expect(save).toHaveBeenCalledOnce();
    const pill = rootEl.querySelector('.rp-protocol-editor-zoom-pill')!;
    expect(pill._text).toBe(`${Math.round(zoom * 100)}%`);
    expect(pill.hasClass('is-visible')).toBe(true);
    (view as any).clearTransientTimers();
  });

  it('centers a node at the current zoom, flashes it and saves the viewport', () => {
    const { view, rootEl } = createShellView();
    const viewport = Object.assign(rootEl.querySelector('.rp-protocol-editor-viewport')!, {
      clientWidth: 800, clientHeight: 600, scrollLeft: 0, scrollTop: 0,
    });
    const doc = (view as any).doc as ProtocolDocumentV1;
    doc.nodes = [{ id: 'n', kind: 'question', x: -100, y: -50, width: 400, height: 200, fields: {} }];
    (view as any).zoom = 2;
    (view as any).applyZoom();
    (view as any).renderDocument();
    const save = vi.spyOn(view as any, 'scheduleViewportSave').mockImplementation(() => {});

    (view as any).centerOnNode('n');

    // Center world (100, 50) → surface (15100, 12050) × 2 minus half of 800×600.
    expect(viewport).toMatchObject({ scrollLeft: 29800, scrollTop: 23800 });
    expect((view as any).nodeElementById.get('n').hasClass('rp-node-located')).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    (view as any).clearTransientTimers();
  });
});

// ── Regression: empty answer text must not fall back to stale node.text ─────

describe('openEditModal — empty multiline field regression (1.22.0 bug)', () => {
  let savedWindow: unknown;
  let savedRAF: unknown;
  let savedDocument: unknown;
  beforeEach(() => {
    savedWindow = (globalThis as any).window;
    savedRAF = (globalThis as any).requestAnimationFrame;
    savedDocument = (globalThis as any).document;
    (globalThis as any).window = globalThis;
    (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) => { cb(0); return 0; };
  });
  afterEach(() => {
    (globalThis as any).window = savedWindow;
    (globalThis as any).requestAnimationFrame = savedRAF;
    (globalThis as any).document = savedDocument;
  });

  it('saves empty answerText as empty string, not undefined', async () => {
    // Reproduces the 1.22.0 bug: clearing answerText kept the stale node.text (' ')
    // because multiline inputs used `|| undefined` — empty string was coerced to undefined
    // and then the field was deleted, causing the parser/runner to fall back to node.text.
    const t = (key: string): string => key;

    const savedNodes: ProtocolNodeRecord[] = [];

    const mockStore = {
      async update(_path: string, mutator: (doc: ProtocolDocumentV1 | null) => ProtocolDocumentV1): Promise<ProtocolDocumentV1> {
        const doc: ProtocolDocumentV1 = {
          schema: 'radiprotocol.protocol', version: 1, id: 'test', title: 'T',
          createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-01T00:00:00Z',
          nodes: [{
            id: 'a1', kind: 'answer', x: 0, y: 0, width: 200, height: 80,
            text: ' ',
            fields: { answerText: ' ' },
          }],
          edges: [],
        };
        const result = mutator(doc);
        savedNodes.push(...result.nodes);
        return result;
      },
      async read() { return null; },
    };

    const mockPlugin = { i18n: { t }, settings: {}, protocolDocumentStore: mockStore } as any;
    const leaf = {} as any;
    const view = new ProtocolEditorView(leaf, mockPlugin);

    const surfaceEl = makeEl('div');
    const viewportEl = makeEl('div');
    // openEditModal checks viewportEl.isConnected before restoring focus
    Object.defineProperty(viewportEl, 'isConnected', { value: true, writable: true });

    (view as any).surfaceEl = surfaceEl;
    (view as any).svgEl = makeEl('svg');
    (view as any).viewportEl = viewportEl;
    (view as any).rootEl = makeEl('div');
    (view as any).protocolPath = 'test.rp.json';
    (view as any).zoom = 1;
    (view as any).doc = {
      schema: 'radiprotocol.protocol', version: 1, id: 'test', title: 'T',
      createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-01T00:00:00Z',
      nodes: [{
        id: 'a1', kind: 'answer', x: 0, y: 0, width: 200, height: 80,
        text: ' ',
        fields: { answerText: ' ' },
      }],
      edges: [],
    } as ProtocolDocumentV1;
    (view as any).loadProtocol = vi.fn(async () => {});

    // openEditModal uses document.body.createDiv — point it at surfaceEl
    (globalThis as any).document = {
      body: {
        createDiv: () => surfaceEl,
      },
      activeElement: null,
    };

    (view as any).openEditModal((view as any).doc.nodes[0]);

    const allTextareas = findAllByTag(surfaceEl, 'textarea');
    const answerTextTA = allTextareas.length >= 2 ? allTextareas[1] : allTextareas[allTextareas.length - 1];
    expect(answerTextTA).toBeDefined();
    answerTextTA!.value = '';

    // Click save — find the Save button
    let saveBtn: MockEl | null = null;
    const stack2 = [surfaceEl];
    while (stack2.length > 0) {
      const cur = stack2.pop()!;
      if (cur._text === 'protocolEditor.save') {
        saveBtn = cur;
        break;
      }
      for (const child of cur.children) stack2.push(child);
    }

    // Trigger click handlers
    if (saveBtn) {
      const handlers = saveBtn._listeners.get('click') ?? [];
      for (const h of handlers) await h({});
    }

    // Verify: answerText must be empty string, not undefined
    const savedAnswer = savedNodes.find(n => n.id === 'a1');
    expect(savedAnswer).toBeDefined();
    expect(savedAnswer!.fields['answerText']).toBe('');
  });
});

describe('openEditModal — Answer authoring', () => {
  let savedDocument: unknown;
  let savedWindow: unknown;

  beforeEach(() => {
    savedDocument = (globalThis as any).document;
    savedWindow = (globalThis as any).window;
    (globalThis as any).window = { requestAnimationFrame: (callback: () => void) => { callback(); return 0; } };
  });

  afterEach(() => {
    (globalThis as any).document = savedDocument;
    (globalThis as any).window = savedWindow;
  });

  interface AnswerModalHarness {
    view: ProtocolEditorView;
    documentBody: MockEl;
    updateSpy: ReturnType<typeof vi.fn>;
    storedDocument(): ProtocolDocumentV1;
  }

  function openAnswerModal(
    initialFields: Record<string, unknown>,
    options: { libraryReadOnly?: boolean } = {},
  ): AnswerModalHarness {
    const documentBody = makeEl('body');
    (globalThis as any).document = { body: documentBody, activeElement: null };

    const fields: Record<string, unknown> = { answerText: 'Answer body' };
    Object.assign(fields, initialFields);
    let stored: ProtocolDocumentV1 = {
      schema: 'radiprotocol.protocol',
      version: 1,
      id: 'answer-authoring',
      title: 'Answer authoring',
      createdAt: '2026-08-20T00:00:00Z',
      updatedAt: '2026-08-20T00:00:00Z',
      nodes: [{
        id: 'answer-1',
        kind: 'answer',
        x: 0,
        y: 0,
        width: 200,
        height: 80,
        text: typeof fields['answerText'] === 'string' ? fields['answerText'] : '',
        fields,
      }],
      edges: [],
    };

    const updateSpy = vi.fn(async (
      _path: string,
      mutator: (document: ProtocolDocumentV1 | null) => ProtocolDocumentV1,
    ): Promise<ProtocolDocumentV1> => {
      stored = mutator(stored);
      return stored;
    });

    const view = new ProtocolEditorView({} as any, {
      i18n: { t },
      settings: {
        protocolFolderPath: 'Protocols',
        snippetFolderPath: '.radiprotocol/snippets',
      },
      protocolDocumentStore: { update: updateSpy },
    } as any);
    const viewportEl = makeEl('div');
    (viewportEl as any).scrollLeft = 15000;
    (viewportEl as any).scrollTop = 12000;
    (view as any).protocolPath = 'Protocols/answer-authoring.rp.json';
    (view as any).doc = stored;
    (view as any).viewportEl = viewportEl;
    (view as any).zoom = 1;
    (view as any).libraryReadOnly = options.libraryReadOnly === true;
    (view as any).restoreEditorFocus = vi.fn();
    (view as any).loadProtocol = vi.fn(async () => {
      (view as any).doc = stored;
    });

    (view as any).openEditModal(stored.nodes[0]);
    return {
      view,
      documentBody,
      updateSpy,
      storedDocument: () => stored,
    };
  }

  async function saveAnswerModal(root: MockEl): Promise<void> {
    const saveButton = findAllByTag(root, 'button').find((button) => button._text === 'Save');
    expect(saveButton).toBeDefined();
    const handlers = saveButton!._listeners.get('click') ?? [];
    expect(handlers).toHaveLength(1);
    for (const handler of handlers) await handler({ target: saveButton });
  }

  function clickModal(root: MockEl, text: string): void {
    const button = findAllByTag(root, 'button').find(b => b._text === text)!;
    expect(button).toBeDefined();
    for (const handler of button._listeners.get('click') ?? []) handler({ target: button });
  }

  it('associates every standalone node field label with its control', () => {
    const h = openAnswerModal({});
    const labels = findAllByTag(h.documentBody, 'label').filter(label => label._text !== '');
    expect(labels.length).toBeGreaterThan(2);
    const controls = ['input', 'textarea', 'select'].flatMap(tag => findAllByTag(h.documentBody, tag));
    for (const label of labels) {
      expect(label._attrs['for']).toBeTruthy();
      expect(controls.filter(control => control._attrs['id'] === label._attrs['for'])).toHaveLength(1);
    }
  });

  it('wraps local Tab in both directions and skips disabled, negative-tabindex and hidden fields', () => {
    const h = openAnswerModal({});
    const backdrop = findAllByClass(h.documentBody, 'rp-protocol-editor-modal-backdrop')[0]!;
    const dialog = findAllByClass(h.documentBody, 'rp-protocol-editor-modal')[0]!;
    const first = findAllByClass(dialog, 'rp-protocol-editor-modal-close')[0]!;
    const last = findAllByTag(dialog, 'button').find(button => button._text === 'Save')!;
    const disabled = makeEl('button');
    const negative = makeEl('input');
    const hidden = makeEl('input');
    hidden.parent = makeEl('div'); hidden.parent.addClass('is-hidden');
    for (const control of [first, last, disabled, negative, hidden]) {
      (control as any).hasAttribute = (name: string) => control === disabled && name === 'disabled';
      (control as any).tabIndex = control === negative ? -2 : 0;
    }
    dialog.querySelectorAll = () => [first, last, disabled, negative, hidden];
    (globalThis as any).document.activeElement = last;
    dispatchKeyDown(backdrop, 'Tab');
    expect(first.focus).toHaveBeenCalledTimes(2); // initial focus + wrap
    (globalThis as any).document.activeElement = first;
    for (const handler of backdrop._listeners.get('keydown') ?? []) handler({ key: 'Tab', shiftKey: true, preventDefault() {} });
    expect(last.focus).toHaveBeenCalledTimes(1);
    expect(disabled.focus).not.toHaveBeenCalled();
    expect(hidden.focus).not.toHaveBeenCalled();
    expect(negative.focus).not.toHaveBeenCalled();
  });

  it.each(['close', 'save', 'delete'])('restores the surviving node or editor after %s, resolving refreshed DOM late', async route => {
    const h = openAnswerModal({});
    const surface = makeEl('div');
    (h.view as any).surfaceEl = surface;
    const old = surface.createDiv({ cls: 'rp-protocol-editor-node', attr: { 'data-node-id': 'answer-1' } });
    let refreshed: MockEl | undefined;
    let finish!: () => void;
    (h.view as any).loadProtocol = vi.fn(() => new Promise<void>(resolve => { finish = () => {
      old.remove();
      if (route !== 'delete') refreshed = surface.createDiv({ cls: 'rp-protocol-editor-node', attr: { 'data-node-id': 'answer-1' } });
      resolve();
    }; }));
    if (route === 'close') {
      clickModal(h.documentBody, 'Cancel');
      expect(old.focus).toHaveBeenCalledOnce();
    } else {
      if (route === 'save') await saveAnswerModal(h.documentBody);
      else {
        clickModal(h.documentBody, 'Delete');
        const confirm = findAllByTag(h.documentBody, 'button').find(button => button._text === 'Confirm delete')!;
        for (const handler of confirm._listeners.get('click') ?? []) await handler({});
      }
      expect(old.focus).not.toHaveBeenCalled();
      finish(); await Promise.resolve();
      if (route === 'save') expect(refreshed!.focus).toHaveBeenCalledOnce();
      else expect((h.view as any).viewportEl.focus).toHaveBeenCalledOnce();
    }
  });

  it.each(['new-focus', 'other-document', 'closed'])('does not restore focus after %s wins a queued close callback', scenario => {
    const h = openAnswerModal({});
    const frames: Array<() => void> = [];
    (globalThis as any).window.requestAnimationFrame = (callback: () => void) => frames.push(callback);
    clickModal(h.documentBody, 'Cancel');
    if (scenario === 'new-focus') (globalThis as any).document.activeElement = makeEl('input');
    if (scenario === 'other-document') (h.view as any).protocolPath = 'other.rp.json';
    if (scenario === 'closed') (h.view as any).documentOwner.close();
    frames.forEach(callback => callback());
    expect((h.view as any).viewportEl.focus).not.toHaveBeenCalled();
  });

  it.each(['entry', 'new-focus', 'disposed'])('guards delayed new-node initial focus: %s', scenario => {
    const h = openAnswerModal({});
    clickModal(h.documentBody, 'Cancel');
    const timers: Array<() => void> = [];
    (globalThis as any).window.setTimeout = (callback: () => void) => timers.push(callback);
    (h.view as any).openEditModal(h.storedDocument().nodes[0], { autofocusFirstTextField: true });
    const close = findAllByClass(h.documentBody, 'rp-protocol-editor-modal-close')[0]!;
    expect(close.focus).toHaveBeenCalledOnce();
    const first = findAllByTag(h.documentBody, 'input').find(control => control._attrs['type'] === 'text' && !control.closest('.is-hidden'))!;
    (globalThis as any).document.activeElement = scenario === 'new-focus' ? makeEl('button') : close;
    if (scenario === 'disposed') (h.view as any).documentOwner.close();
    timers.forEach(callback => callback());
    if (scenario === 'entry') {
      expect(first.focus).toHaveBeenCalledOnce();
      expect(first.select).toHaveBeenCalledOnce();
    } else {
      expect(first.focus).not.toHaveBeenCalled();
      expect(first.select).not.toHaveBeenCalled();
    }
  });

  it('does not override a child-handled Tab event', () => {
    const h = openAnswerModal({});
    const backdrop = findAllByClass(h.documentBody, 'rp-protocol-editor-modal-backdrop')[0]!;
    const preventDefault = vi.fn();
    for (const handler of backdrop._listeners.get('keydown') ?? []) {
      handler({ key: 'Tab', defaultPrevented: true, preventDefault, stopPropagation() {} });
    }
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('protects a dirty draft with Cancel by default and Discard without persistence', () => {
    const h = openAnswerModal({});
    findAllByTag(h.documentBody, 'textarea')[0]!.value = 'draft';
    clickModal(h.documentBody, 'Cancel');
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(1);
    clickModal(h.documentBody, 'Cancel');
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(0);
    expect(findAllByTag(h.documentBody, 'textarea')[0]!.value).toBe('draft');
    clickModal(h.documentBody, 'Cancel');
    clickModal(h.documentBody, 'Discard');
    expect(h.documentBody.children).toHaveLength(0);
    expect(h.updateSpy).not.toHaveBeenCalled();
  });

  it.each([
    ['backdrop', 'cancel'], ['backdrop', 'escape'],
    ['field', 'cancel'], ['field', 'escape'],
    ['detached', 'cancel'], ['detached', 'escape'],
  ] as const)('returns focus inside the node dialog after %s-origin confirmation %s', (origin, route) => {
    const h = openAnswerModal({});
    const field = findAllByTag(h.documentBody, 'textarea')[0]!;
    field.value = 'draft';
    const backdrop = findAllByClass(h.documentBody, 'rp-protocol-editor-modal-backdrop')[0]!;
    const close = findAllByClass(h.documentBody, 'rp-protocol-editor-modal-close')[0]!;
    (globalThis as any).document.activeElement = origin === 'backdrop' ? backdrop : field;
    if (origin === 'backdrop') {
      for (const type of ['pointerdown', 'click']) {
        for (const handler of backdrop._listeners.get(type) ?? []) handler({ target: backdrop });
      }
    } else dispatchKeyDown(backdrop, 'Escape');
    const confirm = findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')[0]!;
    expect(confirm).toBeDefined();
    if (origin === 'detached') field.remove();
    if (route === 'cancel') clickModal(confirm, 'Cancel');
    else dispatchKeyDown(confirm.parent!, 'Escape');
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(0);
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-modal')).toHaveLength(1);
    if (origin === 'field') {
      expect(field.focus).toHaveBeenCalledWith({ preventScroll: true });
      expect(close.focus).toHaveBeenCalledOnce(); // initial focus only
    } else {
      expect(close.focus).toHaveBeenCalledTimes(2); // initial + safe fallback
      expect(field.focus).not.toHaveBeenCalled();
    }
    expect(backdrop.focus).not.toHaveBeenCalled();
    expect(field.value).toBe('draft');
    expect(h.updateSpy).not.toHaveBeenCalled();
  });

  it('makes detached Save inert after ordinary clean close', async () => {
    const h = openAnswerModal({});
    const save = findAllByTag(h.documentBody, 'button').find(b => b._text === 'Save')!;
    clickModal(h.documentBody, 'Cancel');
    for (const handler of save._listeners.get('click') ?? []) await handler({ target: save });
    expect(h.updateSpy).not.toHaveBeenCalled();
  });

  it('treats a reverted field as clean but protects hidden untrimmed start labels', () => {
    const h = openAnswerModal({});
    const field = findAllByTag(h.documentBody, 'textarea')[0]!;
    field.value = 'changed'; field.value = 'Answer body';
    const label = findAllByTag(h.documentBody, 'input').at(-1)!;
    label.value = '  hidden draft  ';
    clickModal(h.documentBody, 'Cancel');
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(1);
  });

  it.each(['close', 'backdrop'])('protects dirty %s requests and ignores a drag originating inside', (route) => {
    const h = openAnswerModal({});
    const textarea = findAllByTag(h.documentBody, 'textarea')[0]!;
    textarea.value = 'draft';
    const backdrop = findAllByClass(h.documentBody, 'rp-protocol-editor-modal-backdrop')[0]!;
    const emit = (type: string, target: MockEl) => {
      for (const handler of backdrop._listeners.get(type) ?? []) handler({ target });
    };
    emit('pointerdown', textarea); emit('click', backdrop);
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(0);
    if (route === 'close') {
      const close = findAllByClass(h.documentBody, 'rp-protocol-editor-modal-close')[0]!;
      for (const handler of close._listeners.get('click') ?? []) handler({ target: close });
    } else { emit('pointerdown', backdrop); emit('click', backdrop); }
    const confirm = findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')[0]!;
    expect(confirm._attrs['role']).toBe('dialog');
    const title = findAllByTag(confirm, 'h3')[0]!;
    expect(title._text).toBe('Save changes to this node?');
    expect(confirm._attrs['aria-labelledby']).toBe(title._attrs['id']);
    expect(confirm._attrs['aria-label']).toBeUndefined();
    const cancel = findAllByTag(confirm, 'button').find(b => b._text === 'Cancel')!;
    expect(cancel.focus).toHaveBeenCalledWith({ preventScroll: true });
    clickModal(h.documentBody, 'Delete');
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(1);
  });

  it('contains Tab and Shift+Tab in the active confirmation', () => {
    const h = openAnswerModal({});
    findAllByTag(h.documentBody, 'textarea')[0]!.value = 'draft';
    clickModal(h.documentBody, 'Cancel');
    const backdrop = findAllByClass(h.documentBody, 'rp-protocol-editor-modal-backdrop')[0]!;
    const dialog = findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')[0]!;
    const cancel = findAllByTag(dialog, 'button').find(b => b._text === 'Cancel')!;
    const discard = findAllByTag(dialog, 'button').find(b => b._text === 'Discard')!;
    const save = findAllByTag(dialog, 'button').find(b => b._text === 'Save')!;
    dialog.querySelectorAll = () => [cancel, discard, save];
    for (const button of [cancel, discard, save]) {
      (button as any).hasAttribute = () => false;
      (button as any).tabIndex = 0;
    }
    (globalThis as any).document.activeElement = save;
    dispatchKeyDown(backdrop, 'Tab');
    expect(cancel.focus).toHaveBeenCalledTimes(2);
    (globalThis as any).document.activeElement = cancel;
    for (const handler of backdrop._listeners.get('keydown') ?? []) handler({ key: 'Tab', shiftKey: true, preventDefault() {}, stopPropagation() {} });
    expect(save.focus).toHaveBeenCalledTimes(1);
  });

  it.each(['text', 'checkbox', 'separator', 'hidden-label'])('guards raw %s changes on Escape and cancels only the confirmation', (category) => {
    const h = openAnswerModal({});
    if (category === 'text') findAllByTag(h.documentBody, 'textarea')[0]!.value = 'draft';
    if (category === 'checkbox') (findAllByTag(h.documentBody, 'input').find(input => input._attrs['type'] === 'checkbox') as any).checked = true;
    if (category === 'separator') findAllByTag(h.documentBody, 'select')[0]!.value = 'space';
    if (category === 'hidden-label') findAllByClass(h.documentBody, 'rp-protocol-editor-modal-start-point-label-field')[0]!.children.find(e => e.tagName === 'INPUT')!.value = ' ';
    const parent = findAllByClass(h.documentBody, 'rp-protocol-editor-modal-backdrop')[0]!;
    dispatchKeyDown(parent, 'Escape');
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(1);
    const nested = findAllByClass(h.documentBody, 'rp-protocol-editor-modal-backdrop')[0]!;
    dispatchKeyDown(nested, 'Escape');
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(0);
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-modal-backdrop')).toHaveLength(1);
    expect(h.updateSpy).not.toHaveBeenCalled();
  });

  it('closes a reverted draft without confirmation', () => {
    const h = openAnswerModal({});
    const field = findAllByTag(h.documentBody, 'textarea')[0]!;
    field.value = 'new'; field.value = 'Answer body';
    clickModal(h.documentBody, 'Cancel');
    expect(h.documentBody.children).toHaveLength(0);
  });

  it.each(['reject', 'null'])('retains dirty fields after %s save and allows retry', async (mode) => {
    const h = openAnswerModal({});
    findAllByTag(h.documentBody, 'textarea')[0]!.value = 'draft';
    if (mode === 'reject') h.updateSpy.mockRejectedValueOnce(new Error('synthetic failure'));
    else h.updateSpy.mockResolvedValueOnce(null);
    await saveAnswerModal(h.documentBody);
    expect(findAllByTag(h.documentBody, 'textarea')[0]!.value).toBe('draft');
    clickModal(h.documentBody, 'Cancel');
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(1);
    await saveAnswerModal(h.documentBody);
    expect(h.documentBody.children).toHaveLength(0);
    expect(h.updateSpy).toHaveBeenCalledTimes(2);
  });

  it('blocks duplicate writes/close/delete while saving and retains later edits', async () => {
    const h = openAnswerModal({});
    const pending = deferredDocument();
    h.updateSpy.mockReturnValueOnce(pending.promise);
    const field = findAllByTag(h.documentBody, 'textarea')[0]!;
    field.value = 'saving';
    const run = saveAnswerModal(h.documentBody);
    await Promise.resolve();
    await saveAnswerModal(h.documentBody);
    clickModal(h.documentBody, 'Delete');
    clickModal(h.documentBody, 'Cancel');
    expect(h.updateSpy).toHaveBeenCalledTimes(1);
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(0);
    field.value = 'newer';
    pending.resolve(h.storedDocument()); await run;
    expect(field.value).toBe('newer');
    expect(h.documentBody.children).toHaveLength(1);
    clickModal(h.documentBody, 'Cancel');
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(1);
  });

  it.each(['resave', 'discard', 'custom-label'])('keeps the persisted projection and incoming labels coherent after in-flight edits: %s', async (action) => {
    const h = openAnswerModal({ answerText: 'A' });
    const original = h.storedDocument();
    original.nodes.push({ ...original.nodes[0]!, id: 'question', kind: 'question', text: 'Question', fields: { questionText: 'Question' } });
    original.edges.push({ id: 'incoming', fromNodeId: 'question', toNodeId: 'answer-1', label: action === 'custom-label' ? 'Custom' : 'A' });
    const render = vi.spyOn(h.view as any, 'renderDocument').mockImplementation(() => {});
    const write = h.updateSpy.getMockImplementation() as (path: string, mutate: (doc: ProtocolDocumentV1 | null) => ProtocolDocumentV1) => Promise<ProtocolDocumentV1>;
    const pending = deferredDocument();
    h.updateSpy.mockImplementationOnce(async (path, mutate) => {
      const updated = await write(path, mutate);
      await pending.promise;
      return updated;
    });
    const field = findAllByTag(h.documentBody, 'textarea')[0]!;
    field.value = 'B';
    const run = saveAnswerModal(h.documentBody);
    await Promise.resolve();
    field.value = 'C';
    pending.resolve(h.storedDocument());
    await run;
    expect(field.value).toBe('C');
    if (action === 'discard') {
      clickModal(h.documentBody, 'Cancel');
      clickModal(h.documentBody, 'Discard');
      expect((h.view as any).doc.nodes[0].fields.answerText).toBe('B');
      expect(render).toHaveBeenCalledTimes(1);
      expect(h.storedDocument().nodes[0]!.fields['answerText']).toBe('B');
    } else {
      await saveAnswerModal(h.documentBody);
      expect(h.storedDocument().nodes[0]!.fields['answerText']).toBe('C');
      expect(h.storedDocument().edges[0]!.label).toBe(action === 'custom-label' ? 'Custom' : 'C');
    }
    expect(h.documentBody.children).toHaveLength(0);
  });

  it('confirmed deletion bypasses dirty-close and rejects duplicate confirmation callbacks', async () => {
    const h = openAnswerModal({});
    findAllByTag(h.documentBody, 'textarea')[0]!.value = 'dirty';
    clickModal(h.documentBody, 'Delete');
    const confirm = findAllByTag(h.documentBody, 'button').find(b => b._text === 'Confirm delete')!;
    expect(confirm).toBeDefined();
    const handlers = confirm._listeners.get('click') ?? [];
    await Promise.all(handlers.flatMap(handler => [handler({ target: confirm }), handler({ target: confirm })]));
    expect(h.updateSpy).toHaveBeenCalledTimes(1);
    expect(h.storedDocument().nodes).toHaveLength(0);
    expect(h.documentBody.children).toHaveLength(0);
    for (const handler of handlers) await handler({ target: confirm });
    expect(h.updateSpy).toHaveBeenCalledTimes(1);
  });

  it.each(['success', 'failure'])('forced disposal suppresses late save %s effects', async (outcome) => {
    const h = openAnswerModal({});
    let resolve!: (doc: ProtocolDocumentV1) => void;
    let reject!: (error: Error) => void;
    h.updateSpy.mockReturnValueOnce(new Promise<ProtocolDocumentV1>((done, fail) => { resolve = done; reject = fail; }));
    const saved = h.storedDocument();
    const pending = saveAnswerModal(h.documentBody);
    await Promise.resolve();
    await h.view.onClose();
    const notices = menuCapture.notices.length;
    if (outcome === 'success') resolve(saved); else reject(new Error('late failure'));
    await pending;
    expect(menuCapture.notices).toHaveLength(notices);
    expect((h.view as any).loadProtocol).not.toHaveBeenCalled();
    expect(h.documentBody.children).toHaveLength(0);
  });

  function deferredDocument() {
    let resolve!: (doc: ProtocolDocumentV1) => void;
    const promise = new Promise<ProtocolDocumentV1>((done) => { resolve = done; });
    return { promise, resolve };
  }

  function enableRealLoads(view: ProtocolEditorView, read: ReturnType<typeof vi.fn>) {
    (view as any).plugin.protocolDocumentStore.read = read;
    (view as any).app = { vault: { getAbstractFileByPath: (path: string) => { const file = new TFile(); file.path = path; return file; } } };
    const renderShell = vi.spyOn(view as any, 'renderShell').mockImplementation(() => {});
    const renderDocument = vi.spyOn(view as any, 'renderDocument').mockImplementation(() => {});
    const load = (path: string) => ProtocolEditorView.prototype.loadProtocol.call(view, path);
    return { load, renderShell, renderDocument };
  }

  it('switching protocols closes the old draft and rejects detached Save callbacks', async () => {
    const h = openAnswerModal({ answerText: 'Old draft' });
    const save = findAllByTag(h.documentBody, 'button').find(button => button._text === 'Save')!;
    const next = { ...h.storedDocument(), id: 'next', title: 'Next document' };
    const loads = enableRealLoads(h.view, vi.fn(async () => next));
    await loads.load('Protocols/next.rp.json');
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-modal-backdrop')).toHaveLength(0);
    for (const handler of save._listeners.get('click') ?? []) await handler({ target: save });
    expect(h.updateSpy).not.toHaveBeenCalled();
    expect((h.view as any).doc).toBe(next);
  });

  it('latest requested protocol remains visible when earlier loading finishes last', async () => {
    const h = openAnswerModal({});
    const first = deferredDocument();
    const second = deferredDocument();
    const read = vi.fn().mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    const loads = enableRealLoads(h.view, read);
    const oldLoad = loads.load('Protocols/old.rp.json');
    const newLoad = loads.load('Protocols/new.rp.json');
    const latest = { ...h.storedDocument(), title: 'Latest' };
    second.resolve(latest);
    await newLoad;
    first.resolve(h.storedDocument());
    await oldLoad;
    expect((h.view as any).protocolPath).toBe('Protocols/new.rp.json');
    expect((h.view as any).doc).toBe(latest);
    expect(loads.renderDocument).toHaveBeenCalledTimes(1);
  });

  it('close during loading removes overlays and prevents late rendering', async () => {
    const h = openAnswerModal({});
    const read = deferredDocument();
    const loads = enableRealLoads(h.view, vi.fn(() => read.promise));
    const pending = loads.load('Protocols/next.rp.json');
    await h.view.onClose();
    read.resolve(h.storedDocument());
    await pending;
    expect((h.view as any).doc).toBeNull();
    expect((h.view as any).protocolPath).toBeNull();
    expect(findAllByClass(h.documentBody, 'rp-protocol-editor-modal-backdrop')).toHaveLength(0);
    expect(loads.renderShell).not.toHaveBeenCalled();
    expect(loads.renderDocument).not.toHaveBeenCalled();
  });

  it.each(['move', 'resize'])('restores a %s preview released at its origin without writing', mode => {
    const h = openAnswerModal({});
    const node = h.storedDocument().nodes[0]!;
    const nodeEl = makeEl();
    const handle = makeEl();
    const target = mode === 'move' ? nodeEl : handle;
    const events = new Map<string, (event: Partial<MouseEvent>) => void>();
    Object.assign(document, {
      addEventListener: (name: string, handler: (event: Partial<MouseEvent>) => void) => events.set(name, handler),
      removeEventListener: (name: string) => events.delete(name),
    });
    const savedWindow = (globalThis as any).window;
    (globalThis as any).window = { requestAnimationFrame: (cb: () => void) => { cb(); return 1; }, cancelAnimationFrame: vi.fn() };
    try {
      (h.view as any).zoom = 2;
      (h.view as any).bindNodeControls(node, nodeEl, handle, makeEl());
      for (const handler of target._listeners.get('mousedown') ?? []) handler({
        target, button: 0, clientX: 0, clientY: 0, preventDefault() {}, stopPropagation() {},
      });
      events.get('mousemove')!({ clientX: 60, clientY: 40 });
      expect((h.view as any).currentNodeGeometry(node)).toMatchObject(mode === 'move' ? { x: 30, y: 20 } : { width: 230, height: 100 });
      expect(node).toMatchObject({ x: 0, y: 0, width: 200, height: 80 });
      events.get('mouseup')!({ clientX: 0, clientY: 0 });
      expect((h.view as any).currentNodeGeometry(node)).toEqual({ x: 0, y: 0, width: 200, height: 80 });
      expect(h.updateSpy).not.toHaveBeenCalled();
      expect(events.size).toBe(0);
    } finally {
      (globalThis as any).window = savedWindow;
    }
  });

  it('switching during a node drag cancels document listeners and cannot save old geometry', async () => {
    const h = openAnswerModal({});
    const savedWindow = (globalThis as any).window;
    const listeners = new Map<string, EventListener>();
    Object.assign((globalThis as any).document, {
      addEventListener: (name: string, handler: EventListener) => listeners.set(name, handler),
      removeEventListener: (name: string, handler: EventListener) => {
        if (listeners.get(name) === handler) listeners.delete(name);
      },
    });
    const cancelFrame = vi.fn();
    (globalThis as any).window = { requestAnimationFrame: () => 1, cancelAnimationFrame: cancelFrame };
    try {
      const nodeEl = makeEl();
      const node = h.storedDocument().nodes[0]!;
      (h.view as any).bindNodeControls(node, nodeEl, makeEl(), makeEl());
      for (const handler of nodeEl._listeners.get('mousedown') ?? []) handler({
        button: 0, clientX: 0, clientY: 0, target: nodeEl,
        preventDefault() {}, stopPropagation() {},
      });
      listeners.get('mousemove')!({ clientX: 50, clientY: 40 } as unknown as Event);
      const lateMouseUp = listeners.get('mouseup')!;
      const next = { ...h.storedDocument(), title: 'Next' };
      const loads = enableRealLoads(h.view, vi.fn(async () => next));
      await loads.load('Protocols/next.rp.json');
      expect(listeners.size).toBe(0);
      expect(cancelFrame).toHaveBeenCalledWith(1);
      expect(h.documentBody.classList.has('rp-protocol-editor-drag-active')).toBe(false);
      lateMouseUp({ clientX: 80, clientY: 60 } as unknown as Event);
      expect(h.updateSpy).not.toHaveBeenCalled();
      expect((h.view as any).doc).toBe(next);
    } finally {
      (globalThis as any).window = savedWindow;
    }
  });

  it('late viewport completion cannot alter the newly loaded document', async () => {
    const h = openAnswerModal({});
    const written = deferredDocument();
    h.updateSpy.mockImplementationOnce(async (_path, mutate) => {
      const doc = mutate(h.storedDocument());
      await written.promise;
      return doc;
    });
    const pending = (h.view as any).persistViewportState();
    const next = { ...h.storedDocument(), title: 'Next', viewport: { x: 99, y: 88, zoom: 2 } };
    const loads = enableRealLoads(h.view, vi.fn(async () => next));
    await loads.load('Protocols/next.rp.json');
    written.resolve(h.storedDocument());
    await pending;
    expect((h.view as any).doc).toBe(next);
    expect((h.view as any).doc.viewport).toEqual({ x: 99, y: 88, zoom: 2 });
  });

  it.each(['freeText', 'radiprotocol_freeText'])('converts %s only on explicit save and keeps the prompt out of the report', async key => {
    const h = openAnswerModal({ [key]: true, answerText: 'Prompt' });
    const root = h.documentBody;
    expect(findAllByTag(root, 'textarea')[0]!.value).toBe('');
    expect(h.storedDocument().nodes[0]!.fields[key]).toBe(true);
    const save = findAllByTag(root, 'button').find(button => button._text === 'Save as regular answer')!;
    for (const handler of save._listeners.get('click')!) await handler({ target: save });
    const saved = h.storedDocument().nodes[0]!;
    expect(saved.fields).toEqual({ displayLabel: 'Prompt', answerText: '' });
    expect(saved.text).toBe('');
  });

  it('keeps the existing library read-only guard authoritative for Answer edits', async () => {
    const harness = openAnswerModal(
      { answerText: 'Original answer', freeText: false },
      { libraryReadOnly: true },
    );
    findAllByTag(harness.documentBody, 'textarea')[0]!.value = 'Changed answer';

    await saveAnswerModal(harness.documentBody);

    expect(harness.updateSpy).not.toHaveBeenCalled();
    expect(harness.storedDocument().nodes[0]!.fields).toEqual({
      answerText: 'Original answer',
      freeText: false,
    });
  });

  it('shows answer text and only the start-point checkbox for ordinary answers', () => {
    const harness = openAnswerModal({});
    expect(findAllByTag(harness.documentBody, 'input').filter(input => input._attrs['type'] === 'checkbox')).toHaveLength(1);
    const answerField = findAllByClass(
      harness.documentBody,
      'rp-protocol-editor-modal-field',
    ).find((field) =>
      field.children.some((child) =>
        child.tagName === 'LABEL' && child._text === 'Answer text'),
    );
    expect(answerField).toBeDefined();
    expect(answerField!.classList.has('is-hidden')).toBe(false);
  });
});

describe('openEditModal — snippet target picker lifecycle', () => {
  let savedDocument: unknown;
  let savedWindow: unknown;
  let savedHTMLElement: unknown;

  beforeEach(() => {
    savedDocument = (globalThis as any).document;
    savedWindow = (globalThis as any).window;
    savedHTMLElement = (globalThis as any).HTMLElement;
    pickerSpies.ctor.mockClear();
    pickerSpies.mount.mockClear();
    pickerSpies.unmount.mockClear();
    pickerSpies.instances.length = 0;
  });

  afterEach(() => {
    (globalThis as any).document = savedDocument;
    (globalThis as any).window = savedWindow;
    (globalThis as any).HTMLElement = savedHTMLElement;
  });

  function clickText(root: MockEl, text: string): MockEl {
    const button = findAllByTag(root, 'button').find(el => el._text === text);
    expect(button).toBeDefined();
    for (const handler of button!._listeners.get('click') ?? []) handler({ target: button });
    return button!;
  }

  async function save(root: MockEl): Promise<void> {
    const saveBtn = findAllByTag(root, 'button').find(el => el._text === 'Save')!;
    for (const handler of saveBtn._listeners.get('click') ?? []) await handler({ target: saveBtn });
  }

  function openSnippetModal(initialFields: Record<string, unknown> = {}) {
    const documentBody = makeEl('body');
    const savedNodes: ProtocolNodeRecord[] = [];
    const node: ProtocolNodeRecord = { id: 's1', kind: 'snippet', x: 0, y: 0, width: 200, height: 80, fields: initialFields };
    const mockStore = {
      async update(_path: string, mutator: (doc: ProtocolDocumentV1) => ProtocolDocumentV1) {
        const doc: ProtocolDocumentV1 = {
          schema: 'radiprotocol.protocol', version: 1, id: 'test', title: 'T',
          createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-01T00:00:00Z',
          nodes: [node], edges: [],
        };
        const result = mutator(doc);
        savedNodes.push(...result.nodes);
        return result;
      },
    };
    const view = new ProtocolEditorView({} as any, {
      i18n: { t },
      settings: { snippetFolderPath: '.radiprotocol/snippets' },
      snippetService: {},
      protocolDocumentStore: mockStore,
    } as any);
    (view as any).protocolPath = 'test.rp.json';
    (view as any).viewportEl = makeEl('div');
    (view as any).loadProtocol = vi.fn(async () => {});
    (globalThis as any).document = { body: documentBody, activeElement: null };
    (globalThis as any).window = {
      setTimeout: (fn: () => void) => { fn(); return 0; },
      requestAnimationFrame: (fn: () => void) => { fn(); return 0; },
    };
    (globalThis as any).HTMLElement = class HTMLElement {};
    (view as any).openEditModal(node);
    return { documentBody, savedNodes };
  }

  it('names and contains the child picker, respects handled Tab, and gives child Escape priority', () => {
    const { documentBody } = openSnippetModal();
    const group = findAllByClass(documentBody, 'rp-protocol-editor-snippet-target-field')[0]!;
    const label = group.children.find(child => child._text === 'Snippet target')!;
    expect(group._attrs['role']).toBe('group');
    expect(group._attrs['aria-labelledby']).toBe(label._attrs['id']);
    expect(label.classList.has('rp-protocol-editor-modal-field-label')).toBe(true);
    const browse = clickText(documentBody, 'Browse');
    const backdrop = findAllByClass(documentBody, 'rp-protocol-editor-snippet-target-picker-backdrop')[0]!;
    const shell = findAllByClass(documentBody, 'rp-protocol-editor-snippet-target-picker-shell')[0]!;
    expect(shell._attrs['role']).toBe('dialog');
    expect(shell._attrs['aria-modal']).toBe('true');
    expect(shell._attrs['aria-labelledby']).toBe(findAllByTag(shell, 'h3')[0]!._attrs['id']);
    const close = findAllByTag(shell, 'button')[0]!;
    expect(close.focus).toHaveBeenCalledOnce();
    shell.querySelectorAll = () => [close];
    (close as any).hasAttribute = () => false;
    (close as any).tabIndex = 0;
    (globalThis as any).document.activeElement = close;
    dispatchKeyDown(backdrop, 'Tab');
    expect(close.focus).toHaveBeenCalledTimes(2);
    const preventDefault = vi.fn();
    for (const handler of backdrop._listeners.get('keydown') ?? []) handler({ key: 'Tab', defaultPrevented: true, preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
    dispatchKeyDown(backdrop, 'Escape');
    expect(pickerSpies.unmount).toHaveBeenCalledOnce();
    expect(findAllByClass(documentBody, 'rp-protocol-editor-modal')).toHaveLength(1);
    expect(browse.focus).toHaveBeenCalledOnce();
    dispatchKeyDown(backdrop, 'Tab'); // detached callback is inert
    expect(close.focus).toHaveBeenCalledTimes(2);
  });

  it('protects target selection, and a detached picker cannot change it after closing', () => {
    const { documentBody, savedNodes } = openSnippetModal();
    clickText(documentBody, 'Browse');
    const select = pickerSpies.instances[0]!.options.onSelect;
    select({ kind: 'folder', relativePath: 'draft/folder' });
    clickText(documentBody, 'Cancel');
    expect(findAllByClass(documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(1);
    clickText(documentBody, 'Discard');
    select({ kind: 'file', relativePath: 'stale.md' });
    expect(documentBody.children).toHaveLength(0);
    expect(savedNodes).toHaveLength(0);
  });

  it('a delayed picker focus return cannot steal focus from dirty confirmation', () => {
    const { documentBody } = openSnippetModal();
    const frames: Array<() => void> = [];
    (globalThis as any).window.requestAnimationFrame = (callback: () => void) => { frames.push(callback); return 0; };
    const browse = clickText(documentBody, 'Browse');
    pickerSpies.instances[0]!.options.onSelect({ kind: 'file', relativePath: 'draft.md' });
    clickText(documentBody, 'Cancel');
    for (const callback of frames) callback();
    expect(browse.focus).not.toHaveBeenCalled();
    const confirm = findAllByClass(documentBody, 'rp-protocol-editor-dirty-confirm')[0]!;
    expect(findAllByTag(confirm, 'button').find(b => b._text === 'Cancel')!.focus).toHaveBeenCalledTimes(1);
  });

  it('selecting a folder persists subfolderPath only', async () => {
    const { documentBody, savedNodes } = openSnippetModal();
    clickText(documentBody, 'Browse');
    pickerSpies.instances[0]!.options.onSelect({ kind: 'folder', relativePath: 'abdomen/ct' });
    await save(documentBody);
    const saved = savedNodes[savedNodes.length - 1]!;
    expect(saved.fields.subfolderPath).toBe('abdomen/ct');
    expect(saved.fields.snippetPath).toBeUndefined();
  });

  it('selecting a file persists snippetPath only', async () => {
    const { documentBody, savedNodes } = openSnippetModal({ subfolderPath: 'old' });
    clickText(documentBody, 'Browse');
    pickerSpies.instances[0]!.options.onSelect({ kind: 'file', relativePath: 'abdomen/ct/report.md' });
    await save(documentBody);
    const saved = savedNodes[savedNodes.length - 1]!;
    expect(saved.fields.snippetPath).toBe('abdomen/ct/report.md');
    expect(saved.fields.subfolderPath).toBeUndefined();
  });

  it('cancelling the picker preserves the existing target', async () => {
    const { documentBody, savedNodes } = openSnippetModal({ subfolderPath: 'existing/folder' });
    clickText(documentBody, 'Browse');
    const pickerClose = findAllByClass(documentBody, 'rp-protocol-editor-modal-close').find(el => el.closest('.rp-protocol-editor-snippet-target-picker-shell'))!;
    for (const handler of pickerClose._listeners.get('click') ?? []) handler({ target: pickerClose });
    await save(documentBody);
    const saved = savedNodes[savedNodes.length - 1]!;
    expect(saved.fields.subfolderPath).toBe('existing/folder');
    expect(saved.fields.snippetPath).toBeUndefined();
  });

  it('closing the parent while the picker is open unmounts and removes the picker overlay', () => {
    const { documentBody } = openSnippetModal();
    clickText(documentBody, 'Browse');
    expect(findAllByClass(documentBody, 'rp-protocol-editor-snippet-target-picker-backdrop')).toHaveLength(1);
    const parentCloseBtn = findAllByClass(documentBody, 'rp-protocol-editor-modal-close').find(el => !el.closest('.rp-protocol-editor-snippet-target-picker-shell'))!;
    for (const handler of parentCloseBtn._listeners.get('click') ?? []) handler({ target: parentCloseBtn });
    expect(pickerSpies.unmount).toHaveBeenCalledTimes(1);
    expect(findAllByClass(documentBody, 'rp-protocol-editor-snippet-target-picker-backdrop')).toHaveLength(0);
  });

  it('Escape closes the picker before the parent and restores focus to Browse', () => {
    const { documentBody } = openSnippetModal();
    const browseBtn = clickText(documentBody, 'Browse');
    const pickerBackdrop = findAllByClass(documentBody, 'rp-protocol-editor-snippet-target-picker-backdrop')[0]!;
    dispatchKeyDown(pickerBackdrop, 'Escape');
    expect(pickerSpies.unmount).toHaveBeenCalledTimes(1);
    expect(findAllByClass(documentBody, 'rp-protocol-editor-snippet-target-picker-backdrop')).toHaveLength(0);
    expect(browseBtn.focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(findAllByClass(documentBody, 'rp-protocol-editor-modal')).toHaveLength(1);
  });
});

describe('ProtocolEditorView: node-kind creation picker omits text-block (Phase 3)', () => {
  function openPickerDocument(): MockEl {
    const documentBody = makeEl('body');
    (globalThis as any).document = { body: documentBody, activeElement: null };
    return documentBody;
  }

  it('openNodeKindPickerAtWorldPoint offers start/question/answer/snippet and NOT text-block', () => {
    const { view } = createTestView();
    const documentBody = openPickerDocument();
    (view as any).openNodeKindPickerAtWorldPoint(0, 0);
    const kinds = nodeKindsInPicker(documentBody);
    expect(kinds).toEqual(['start', 'question', 'answer', 'snippet']);
    expect(kinds).not.toContain('text-block');
  });

  it('the connected node picker offers the same set and NOT text-block', () => {
    const { view } = createTestView();
    const documentBody = openPickerDocument();
    (view as any).openNodeKindPickerAtWorldPoint(0, 0, 'node-1');
    const kinds = nodeKindsInPicker(documentBody);
    expect(kinds).toEqual(['start', 'question', 'answer', 'snippet']);
    expect(kinds).not.toContain('text-block');
  });

  it('positions the compact kind picker near the pointer and closes on Escape', () => {
    const { view } = createTestView();
    const documentBody = openPickerDocument();
    const savedWindow = (globalThis as any).window;
    const savedHTMLElement = (globalThis as any).HTMLElement;
    (globalThis as any).window = { requestAnimationFrame: (cb: () => void) => { cb(); return 0; } };
    (globalThis as any).HTMLElement = class HTMLElement {};
    try {
      (view as any).openNodeKindPickerAtWorldPoint(0, 0, undefined, { x: 300, y: 200 });
      const picker = documentBody.querySelector('.rp-protocol-editor-kind-picker')!;
      expect(picker).toBeDefined();
      expect(picker._attrs['style']).toBe('left:308px;top:208px;');
      expect(picker._attrs['role']).toBe('dialog');
      expect(documentBody.querySelector('.rp-protocol-editor-modal')).toBeNull();
      dispatchKeyDown(picker, 'Escape');
      expect(documentBody.querySelector('.rp-protocol-editor-kind-backdrop')).toBeNull();
    } finally {
      (globalThis as any).window = savedWindow;
      (globalThis as any).HTMLElement = savedHTMLElement;
    }
  });

  it('both pickers hide Start when the current document already has one', () => {
    const { view } = createTestView();
    (view as any).doc.nodes.unshift({
      id: 'start', kind: 'start', x: 0, y: 0, width: 200, height: 80, fields: {},
    });
    const documentBody = openPickerDocument();

    (view as any).openNodeKindPickerAtWorldPoint(0, 0);
    expect(nodeKindsInPicker(documentBody)).toEqual(['question', 'answer', 'snippet']);

    documentBody.empty();
    (view as any).openNodeKindPickerAtWorldPoint(0, 0, 'node-1');
    expect(nodeKindsInPicker(documentBody)).toEqual(['question', 'answer', 'snippet']);
  });
});

describe('ProtocolEditorView: loop toggle authoring + badge', () => {
  let savedWindow: unknown;
  let savedRAF: unknown;
  let savedDocument: unknown;
  beforeEach(() => {
    savedWindow = (globalThis as any).window;
    savedRAF = (globalThis as any).requestAnimationFrame;
    savedDocument = (globalThis as any).document;
    (globalThis as any).window = globalThis;
    (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) => { cb(0); return 0; };
  });
  afterEach(() => {
    (globalThis as any).window = savedWindow;
    (globalThis as any).requestAnimationFrame = savedRAF;
    (globalThis as any).document = savedDocument;
  });

  function createLoopableView(): { view: ProtocolEditorView; surfaceEl: MockEl; documentBody: MockEl; updateSpy: ReturnType<typeof vi.fn> } {
    const documentBody = makeEl('body');
    (globalThis as any).document = { body: documentBody, activeElement: null };

    const holder: { view: ProtocolEditorView | null } = { view: null };
    const updateSpy = vi.fn(async (_path: string, mutator: (doc: ProtocolDocumentV1) => ProtocolDocumentV1): Promise<ProtocolDocumentV1> => {
      const current = (holder.view as any).doc as ProtocolDocumentV1;
      const updated = mutator(current);
      (holder.view as any).doc = updated;
      return updated;
    });

    const mockPlugin = {
      i18n: { t },
      settings: { snippetFolderPath: '.radiprotocol/snippets' },
      protocolDocumentStore: { update: updateSpy },
    } as any;

    const leaf = {} as any;
    const view = new ProtocolEditorView(leaf, mockPlugin);
    holder.view = view;

    const surfaceEl = makeEl('div');
    const svgEl = makeEl('svg');
    const viewportEl = makeEl('div');
    const rootEl = makeEl('div');
    (view as any).surfaceEl = surfaceEl;
    (view as any).svgEl = svgEl;
    (view as any).viewportEl = viewportEl;
    (view as any).rootEl = rootEl;
    (view as any).protocolPath = 'test.rp.json';
    (view as any).zoom = 1;
    (view as any).loadProtocol = vi.fn(async () => {});

    const doc: ProtocolDocumentV1 = {
      schema: 'radiprotocol.protocol',
      version: 1,
      id: 'test-doc',
      title: 'Test Protocol',
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
      nodes: [
        { id: 'node-q', kind: 'question', x: 100, y: 100, width: 200, height: 80, text: 'Where?', fields: { questionText: 'Where?' } },
      ],
      edges: [],
    };
    (view as any).doc = doc;

    return { view, surfaceEl, documentBody, updateSpy };
  }

  function findLoopCheckbox(root: MockEl): MockEl | undefined {
    const checkboxes = findAllByTag(root, 'input').filter((i) => i._attrs['type'] === 'checkbox');
    return checkboxes.find((c) => {
      const label = c.parent;
      const span = label?.children.find((ch) => ch.tagName === 'SPAN');
      return span?._text === 'Loop';
    });
  }

  function findButtonByText(root: MockEl, text: string): MockEl | undefined {
    return findAllByTag(root, 'button').find((b) => b._text === text);
  }

  it('persisting the loop toggle writes fields.loop === true to the node record', async () => {
    const { view, documentBody, updateSpy } = createLoopableView();
    (view as any).openEditModal((view as any).doc.nodes[0]);

    const loopCheckbox = findLoopCheckbox(documentBody);
    expect(loopCheckbox).toBeDefined();
    expect(loopCheckbox!._attrs['type']).toBe('checkbox');
    // Initial state: loop absent → checkbox unchecked.
    expect((loopCheckbox as any).checked).toBe(false);

    (loopCheckbox as any).checked = true;

    const saveBtn = findButtonByText(documentBody, 'Save');
    expect(saveBtn).toBeDefined();
    const handlers = saveBtn!._listeners.get('click') ?? [];
    expect(handlers.length).toBe(1);
    for (const handler of handlers) await handler({});

    expect(updateSpy).toHaveBeenCalledTimes(1);
    const persisted = (view as any).doc as ProtocolDocumentV1;
    expect(persisted.nodes[0]!.fields['loop']).toBe(true);
    expect(persisted.nodes[0]!.fields['questionText']).toBe('Where?');
  });

  it('leaving the loop toggle unchecked omits fields.loop from the persisted record', async () => {
    const { view, documentBody, updateSpy } = createLoopableView();
    (view as any).openEditModal((view as any).doc.nodes[0]);

    const loopCheckbox = findLoopCheckbox(documentBody);
    expect(loopCheckbox).toBeDefined();
    expect((loopCheckbox as any).checked).toBe(false);
    // Leave unchecked.

    const saveBtn = findButtonByText(documentBody, 'Save');
    const handlers = saveBtn!._listeners.get('click') ?? [];
    for (const handler of handlers) await handler({});

    expect(updateSpy).toHaveBeenCalledTimes(1);
    const persisted = (view as any).doc as ProtocolDocumentV1;
    expect(persisted.nodes[0]!.fields['loop']).toBeUndefined();
  });

  it('renderDocument renders a loop badge with aria-label on a looped question', () => {
    const { view, surfaceEl } = createLoopableView();
    (view as any).doc.nodes[0].fields['loop'] = true;
    (view as any).renderDocument();

    const badges = findAllByClass(surfaceEl, 'rp-protocol-editor-node-loop-badge');
    expect(badges.length).toBe(1);
    expect(badges[0]!._attrs['aria-label']).toBe('Loop question');
  });

  it('renderDocument omits the loop badge on an ordinary question', () => {
    const { view, surfaceEl } = createLoopableView();
    (view as any).renderDocument();

    const badges = findAllByClass(surfaceEl, 'rp-protocol-editor-node-loop-badge');
    expect(badges.length).toBe(0);
  });
});

// ── Loop-exit edge rendering ────────────────────────────────────────────────

describe('ProtocolEditorView: loop-exit edge colorization', () => {
  function createEdgeView(): { view: ProtocolEditorView; svgEl: MockEl; surfaceEl: MockEl } {
    const mockPlugin = {
      i18n: { t },
      settings: { snippetFolderPath: '.radiprotocol/snippets' },
      protocolDocumentStore: {},
    } as any;

    const view = new ProtocolEditorView({} as any, mockPlugin);
    const surfaceEl = makeEl('div');
    const svgEl = makeEl('svg');
    const viewportEl = makeEl('div');
    const rootEl = makeEl('div');
    (view as any).surfaceEl = surfaceEl;
    (view as any).svgEl = svgEl;
    (view as any).viewportEl = viewportEl;
    (view as any).rootEl = rootEl;
    (view as any).protocolPath = 'test.rp.json';
    (view as any).zoom = 1;

    const doc: ProtocolDocumentV1 = {
      schema: 'radiprotocol.protocol',
      version: 1,
      id: 'test-doc',
      title: 'Test Protocol',
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
      nodes: [
        { id: 'node-loop', kind: 'question', x: 100, y: 100, width: 200, height: 80, text: 'Repeat?', fields: { questionText: 'Repeat?', loop: true } },
        { id: 'node-body', kind: 'question', x: 400, y: 100, width: 200, height: 80, text: 'Next finding?', fields: { questionText: 'Next finding?' } },
        { id: 'node-exit', kind: 'text-block', x: 100, y: 300, width: 200, height: 80, text: 'Wrap up', fields: { content: 'Wrap up' } },
      ],
      edges: [
        { id: 'edge-body', fromNodeId: 'node-loop', toNodeId: 'node-body' },
        { id: 'edge-exit', fromNodeId: 'node-loop', toNodeId: 'node-exit', label: 'Done', isLoopExit: true },
      ],
    };
    (view as any).doc = doc;

    return { view, svgEl, surfaceEl };
  }

  // createSvg() in this harness stores `attr.class` verbatim (real SVG elements
  // expose it through classList), so edge classes are asserted via the attribute.
  function edgeGroup(svgEl: MockEl, edgeId: string): MockEl | undefined {
    return svgEl.children.find((child) => child._attrs['data-edge-id'] === edgeId);
  }

  function edgePath(group: MockEl | undefined, kind: 'visible' | 'hitbox'): MockEl | undefined {
    return group?.children.find((child) => {
      if (child.tagName !== 'PATH') return false;
      const cls = child._attrs['class'] ?? '';
      return kind === 'hitbox' ? cls.includes('-hitbox') : !cls.includes('-hitbox');
    });
  }

  it('marks the loop-exit edge with is-loop-exit and leaves the body edge unmarked', () => {
    const { view, svgEl } = createEdgeView();
    (view as any).renderDocument();

    const exitPath = edgePath(edgeGroup(svgEl, 'edge-exit'), 'visible');
    expect(exitPath?._attrs['class']).toBe('rp-protocol-editor-edge');
    expect(exitPath?.classList.has('is-loop-exit')).toBe(true);
    expect(edgePath(edgeGroup(svgEl, 'edge-body'), 'visible')?.classList.has('is-loop-exit')).toBe(false);
  });

  it('keeps the loop-exit hitbox unmarked so only the visible stroke is colorized', () => {
    const { view, svgEl } = createEdgeView();
    (view as any).renderDocument();

    const hitbox = edgePath(edgeGroup(svgEl, 'edge-exit'), 'hitbox');
    expect(hitbox?._attrs['class']).toBe('rp-protocol-editor-edge-hitbox');
    expect(hitbox?.classList.has('is-loop-exit')).toBe(false);
  });

  it('CSS renders loop-exit edges in green (tripwire)', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { readFileSync } = require('node:fs') as typeof import('node:fs');
    const cssPath = require.resolve('../../styles/protocol-editor.css');
    const css = readFileSync(cssPath, 'utf8');
    const exitRule = css.match(/\.rp-protocol-editor-edge\.is-loop-exit\s*\{[^}]*\}/);
    expect(exitRule?.[0]).toContain('stroke: var(--color-green');
  });
});

describe('ProtocolEditorView: node deletion state synchronization', () => {
  it('uses the successful Start deletion result before the asynchronous reload finishes', async () => {
    const savedWindow = (globalThis as any).window;
    const savedHTMLElement = (globalThis as any).HTMLElement;
    const savedDocument = (globalThis as any).document;
    const documentBody = makeEl('body');
    (globalThis as any).document = { body: documentBody, activeElement: null };
    (globalThis as any).window = {
      requestAnimationFrame: (callback: () => void) => { callback(); return 0; },
      setTimeout: (callback: () => void) => { callback(); return 0; },
    };
    (globalThis as any).HTMLElement = class HTMLElement {};
    try {
      const startNode: ProtocolNodeRecord = {
        id: 'start', kind: 'start', x: 0, y: 0, width: 200, height: 80, fields: {},
      };
      let stored: ProtocolDocumentV1 = {
        schema: 'radiprotocol.protocol', version: 1, id: 'delete-start', title: 'Delete Start',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
        nodes: [startNode], edges: [],
      };
      const update = vi.fn(async (_path: string, mutator: (doc: ProtocolDocumentV1) => ProtocolDocumentV1) => {
        stored = mutator(stored);
        return stored;
      });
      const view = new ProtocolEditorView({} as any, {
        i18n: { t }, settings: { snippetFolderPath: '.radiprotocol/snippets' },
        protocolDocumentStore: { update },
      } as any);
      (view as any).protocolPath = 'delete-start.rp.json';
      (view as any).doc = stored;
      (view as any).viewportEl = makeEl('div');
      (view as any).zoom = 1;
      (view as any).loadProtocol = vi.fn(() => new Promise<void>(() => {}));

      (view as any).openEditModal(startNode);
      const deleteBtn = findAllByTag(documentBody, 'button').find(button => button._text === 'Delete')!;
      for (const handler of deleteBtn._listeners.get('click') ?? []) handler({ target: deleteBtn });
      const confirmBtn = findAllByTag(documentBody, 'button').find(button => button._text === 'Confirm delete')!;
      for (const handler of confirmBtn._listeners.get('click') ?? []) await handler({ target: confirmBtn });

      expect((view as any).doc.nodes).toEqual([]);
      expect((view as any).loadProtocol).toHaveBeenCalledWith('delete-start.rp.json', expect.objectContaining({ path: 'delete-start.rp.json' }));

      (view as any).openNodeKindPickerAtWorldPoint(0, 0);
      expect(nodeKindsInPicker(documentBody)).toEqual(['start', 'question', 'answer', 'snippet']);
      documentBody.empty();
      (view as any).openNodeKindPickerAtWorldPoint(0, 0, 'start');
      expect(nodeKindsInPicker(documentBody)).toEqual(['start', 'question', 'answer', 'snippet']);
    } finally {
      (globalThis as any).window = savedWindow;
      (globalThis as any).HTMLElement = savedHTMLElement;
      (globalThis as any).document = savedDocument;
    }
  });

  it('does not apply a stale deletion result after another protocol loads', async () => {
    const savedWindow = (globalThis as any).window;
    const savedHTMLElement = (globalThis as any).HTMLElement;
    const savedDocument = (globalThis as any).document;
    const documentBody = makeEl('body');
    (globalThis as any).document = { body: documentBody, activeElement: null };
    (globalThis as any).window = {
      requestAnimationFrame: (callback: () => void) => { callback(); return 0; },
      setTimeout: (callback: () => void) => { callback(); return 0; },
    };
    (globalThis as any).HTMLElement = class HTMLElement {};
    try {
      const startNode: ProtocolNodeRecord = {
        id: 'start', kind: 'start', x: 0, y: 0, width: 200, height: 80, fields: {},
      };
      const deletingDoc: ProtocolDocumentV1 = {
        schema: 'radiprotocol.protocol', version: 1, id: 'deleting', title: 'Deleting',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
        nodes: [startNode], edges: [],
      };
      const activeDoc: ProtocolDocumentV1 = {
        ...deletingDoc,
        id: 'active',
        title: 'Active',
        nodes: [{
          id: 'active-question', kind: 'question', x: 0, y: 0, width: 200, height: 80,
          fields: { questionText: 'Active' },
        }],
      };
      const holder: { view: ProtocolEditorView | null } = { view: null };
      const update = vi.fn(async (_path: string, mutator: (doc: ProtocolDocumentV1) => ProtocolDocumentV1) => {
        const deleted = mutator(deletingDoc);
        (holder.view as any).protocolPath = 'active.rp.json';
        (holder.view as any).doc = activeDoc;
        (holder.view as any).loadGeneration += 1;
        return deleted;
      });
      const view = new ProtocolEditorView({} as any, {
        i18n: { t }, settings: { snippetFolderPath: '.radiprotocol/snippets' },
        protocolDocumentStore: { update },
      } as any);
      holder.view = view;
      (view as any).protocolPath = 'deleting.rp.json';
      (view as any).doc = deletingDoc;
      (view as any).viewportEl = makeEl('div');
      (view as any).zoom = 1;
      (view as any).loadProtocol = vi.fn(async () => {});

      (view as any).openEditModal(startNode);
      const deleteBtn = findAllByTag(documentBody, 'button').find(button => button._text === 'Delete')!;
      for (const handler of deleteBtn._listeners.get('click') ?? []) handler({ target: deleteBtn });
      const confirmBtn = findAllByTag(documentBody, 'button').find(button => button._text === 'Confirm delete')!;
      for (const handler of confirmBtn._listeners.get('click') ?? []) await handler({ target: confirmBtn });

      expect((view as any).protocolPath).toBe('active.rp.json');
      expect((view as any).doc).toBe(activeDoc);
      expect((view as any).loadProtocol).not.toHaveBeenCalled();
    } finally {
      (globalThis as any).window = savedWindow;
      (globalThis as any).HTMLElement = savedHTMLElement;
      (globalThis as any).document = savedDocument;
    }
  });
});

describe('ProtocolEditorView: ordinary Question edge labels', () => {
  it('preserves a typed Q-to-Q label through save and reopen', async () => {
    const savedDocument = (globalThis as any).document;
    const savedWindow = (globalThis as any).window;
    const savedHTMLElement = (globalThis as any).HTMLElement;
    const documentBody = makeEl('body');
    (globalThis as any).document = { body: documentBody, activeElement: null };
    (globalThis as any).window = {
      requestAnimationFrame: (callback: () => void) => { callback(); return 0; },
    };
    (globalThis as any).HTMLElement = class HTMLElement {};
    try {
      const source: ProtocolNodeRecord = {
        id: 'q-source', kind: 'question', x: 0, y: 0, width: 200, height: 80,
        text: 'Source', fields: { questionText: 'Source' },
      };
      const target: ProtocolNodeRecord = {
        id: 'q-target', kind: 'question', x: 300, y: 0, width: 200, height: 80,
        text: 'Target', fields: { questionText: 'Target' },
      };
      let stored: ProtocolDocumentV1 = {
        schema: 'radiprotocol.protocol', version: 1, id: 'q-label', title: 'Q label',
        createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
        nodes: [source, target],
        edges: [{ id: 'q-edge', fromNodeId: source.id, toNodeId: target.id }],
      };
      const update = vi.fn(async (_path: string, mutator: (doc: ProtocolDocumentV1) => ProtocolDocumentV1) => {
        stored = mutator(stored);
        return stored;
      });
      const view = new ProtocolEditorView({} as any, {
        i18n: { t }, settings: { snippetFolderPath: '.radiprotocol/snippets' },
        protocolDocumentStore: { update },
      } as any);
      (view as any).protocolPath = 'q-label.rp.json';
      (view as any).doc = stored;
      (view as any).viewportEl = makeEl('div');
      (view as any).zoom = 1;
      (view as any).loadProtocol = vi.fn(async () => { (view as any).doc = stored; });

      (view as any).openEdgeModal(stored.edges[0]);
      const labelInput = findAllByTag(documentBody, 'input').find(input => input._attrs['type'] === 'text')!;
      labelInput.value = '  Follow up  ';
      const saveBtn = findAllByTag(documentBody, 'button').find(button => button._text === 'Save')!;
      for (const handler of saveBtn._listeners.get('click') ?? []) await handler({ target: saveBtn });

      expect(stored.edges[0]?.label).toBe('Follow up');
      expect((view as any).doc.edges[0]?.label).toBe('Follow up');

      (view as any).openEdgeModal((view as any).doc.edges[0]);
      const reopenedInput = findAllByTag(documentBody, 'input').find(input => input._attrs['type'] === 'text')!;
      expect(reopenedInput.value).toBe('Follow up');
    } finally {
      (globalThis as any).document = savedDocument;
      (globalThis as any).window = savedWindow;
      (globalThis as any).HTMLElement = savedHTMLElement;
    }
  });
});

describe('ProtocolEditorView: optionOrder FR-6 append + FR-5 drag-persist', () => {
  let savedWindow: unknown;
  let savedRAF: unknown;
  let savedDocument: unknown;
  beforeEach(() => {
    savedWindow = (globalThis as any).window;
    savedRAF = (globalThis as any).requestAnimationFrame;
    savedDocument = (globalThis as any).document;
    (globalThis as any).window = globalThis;
    (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) => { cb(0); return 0; };
  });
  afterEach(() => {
    (globalThis as any).window = savedWindow;
    (globalThis as any).requestAnimationFrame = savedRAF;
    (globalThis as any).document = savedDocument;
  });

  function createOptionOrderView(): { view: ProtocolEditorView; documentBody: MockEl; updateSpy: ReturnType<typeof vi.fn> } {
    const documentBody = makeEl('body');
    (globalThis as any).document = { body: documentBody, activeElement: null };
    const holder: { view: ProtocolEditorView | null } = { view: null };
    const updateSpy = vi.fn(async (_path: string, mutator: (doc: ProtocolDocumentV1) => ProtocolDocumentV1): Promise<ProtocolDocumentV1> => {
      const current = (holder.view as any).doc as ProtocolDocumentV1;
      const updated = mutator(current);
      (holder.view as any).doc = updated;
      return updated;
    });
    const mockPlugin = { i18n: { t }, settings: { snippetFolderPath: '.radiprotocol/snippets' }, protocolDocumentStore: { update: updateSpy } } as any;
    const view = new ProtocolEditorView({} as any, mockPlugin);
    holder.view = view;
    (view as any).surfaceEl = makeEl('div');
    (view as any).svgEl = makeEl('svg');
    (view as any).viewportEl = makeEl('div');
    (view as any).rootEl = makeEl('div');
    (view as any).protocolPath = 'test.rp.json';
    (view as any).zoom = 1;
    (view as any).loadProtocol = vi.fn(async () => {});
    (view as any).restoreEditorFocus = vi.fn();
    const doc: ProtocolDocumentV1 = {
      schema: 'radiprotocol.protocol', version: 1, id: 'test-doc', title: 'Test',
      createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-01T00:00:00Z',
      nodes: [
        { id: 'node-q', kind: 'question', x: 100, y: 100, width: 200, height: 80, text: 'Pick', fields: { questionText: 'Pick', optionOrder: ['e-a'] } },
        { id: 'node-a', kind: 'answer', x: 300, y: 100, width: 200, height: 80, text: 'A', fields: { answerText: 'A' } },
      ],
      edges: [{ id: 'e-a', fromNodeId: 'node-q', toNodeId: 'node-a' }],
    };
    (view as any).doc = doc;
    return { view, documentBody, updateSpy };
  }

  async function press(root: MockEl, text: string) {
    const button = findAllByTag(root, 'button').find(b => b._text === text)!;
    for (const handler of button._listeners.get('click') ?? []) await handler({ target: button });
  }

  function builder(readOnly = false) {
    const h = createOptionOrderView();
    const editor = h.view as any;
    editor.scenarioMode = true;
    editor.libraryReadOnly = readOnly;
    editor.renderDocument();
    const surface = editor.surfaceEl as MockEl;
    const click = (selector: string) => {
      const target = surface.querySelector(selector)!;
      for (const handler of target._listeners.get('click') ?? []) handler({ target });
    };
    return { ...h, editor, surface, click };
  }

  it('edits an answer in place, keeps the draft on failure, and restores separate cards on switching back', async () => {
    const { editor, surface, click, documentBody, updateSpy } = builder();
    expect(surface.querySelectorAll('.rp-protocol-editor-node')).toHaveLength(1);
    expect(editor.svgEl.children).toHaveLength(0);
    expect(surface.querySelector('.rp-scenario-row')!.querySelector('.rp-protocol-editor-port-output')!._attrs['data-node-id']).toBe('node-a');
    click('.rp-scenario-caption');
    expect(documentBody.children).toHaveLength(0);
    const form = surface.querySelector('.rp-scenario-edit')!;
    const label = findAllByTag(form, 'input')[0]!;
    label.value = 'Updated';
    findAllByTag(form, 'textarea')[0]!.value = 'New text';
    updateSpy.mockRejectedValueOnce(new Error('Write failed'));
    await press(form, 'Save');
    expect(label.value).toBe('Updated');
    expect(surface.querySelector('.rp-scenario-edit')).toBe(form);
    expect(editor.doc.nodes[1].text).toBe('A');
    await press(form, 'Save');
    expect(editor.doc.nodes[1].fields).toMatchObject({ displayLabel: 'Updated', answerText: 'New text' });
    expect(editor.doc.edges[0].label).toBe('Updated');
    expect(surface.querySelector('.rp-scenario-edit')).toBeNull();
    editor.scenarioMode = false;
    editor.renderDocument();
    expect(surface.querySelectorAll('.rp-protocol-editor-node')).toHaveLength(2);
    expect(editor.svgEl.children).toHaveLength(1);
  });

  it('cancels inline question text on Escape and retains option order on save', async () => {
    const { editor, surface, click, updateSpy } = builder();
    click('.rp-protocol-editor-node-title');
    const form = surface.querySelector('.rp-scenario-edit')!;
    findAllByTag(form, 'textarea')[0]!.value = 'Discard';
    for (const handler of form._listeners.get('keydown') ?? []) handler({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
    expect(surface.querySelector('.rp-scenario-edit')).toBeNull();
    expect(updateSpy).not.toHaveBeenCalled();
    click('.rp-protocol-editor-node-title');
    findAllByTag(surface, 'textarea')[0]!.value = 'Pick again';
    await press(surface, 'Save');
    expect(editor.doc.nodes[0].fields).toEqual({ questionText: 'Pick again', optionOrder: ['e-a'] });
    expect(updateSpy).toHaveBeenCalledOnce();
  });

  it.each(['LR', 'TB'])('routes the continuation from the row port at the current zoom (%s)', direction => {
    const { editor, surface } = builder();
    const doc = editor.doc as ProtocolDocumentV1;
    doc.nodes.push({ ...doc.nodes[0]!, id: 'next', x: 800, y: 400 });
    editor.layoutDirection = direction;
    editor.zoom = 2;
    editor.renderDocument();
    const port = surface.querySelector('.rp-scenario-row')!.querySelector('.rp-protocol-editor-port-output')!;
    expect(port._attrs['data-port-side']).toBe(direction === 'LR' ? 'right' : 'bottom');
    Object.assign(port, { getBoundingClientRect: () => ({ left: 301, top: 211, width: 18, height: 18 }) });
    Object.assign(editor.viewportEl, { getBoundingClientRect: () => ({ left: 10, top: 20 }), scrollLeft: 100, scrollTop: 40 });
    Object.assign(editor.nodeElementById.get('next'), { offsetWidth: 200, offsetHeight: 80 });
    doc.edges.push({ id: 'continuation', fromNodeId: 'node-a', toNodeId: 'next' });
    editor.renderEdges();
    expect(editor.svgEl.children).toHaveLength(1);
    expect(editor.svgEl.children[0]._attrs['data-edge-id']).toBe('continuation');
    expect(editor.svgEl.children[0].children[0]._attrs.d).toMatch(/^M 200 120 /);
    expect(doc.edges[1]?.fromNodeId).toBe('node-a');
  });

  it('does not open inline controls in a managed protocol', () => {
    const { surface, click, updateSpy } = builder(true);
    expect(surface.querySelector('.rp-scenario-more')).toBeNull();
    expect(surface.querySelector('.rp-scenario-caption')!.disabled).toBe(true);
    click('.rp-protocol-editor-node-title');
    expect(surface.querySelector('.rp-scenario-edit')).toBeNull();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('does not repaint a late inline save over a different document', async () => {
    const { editor, surface, click, updateSpy } = builder();
    click('.rp-protocol-editor-node-title');
    let finish!: (doc: ProtocolDocumentV1) => void;
    updateSpy.mockReturnValueOnce(new Promise<ProtocolDocumentV1>(resolve => { finish = resolve; }));
    const redraw = vi.spyOn(editor, 'renderDocument');
    const pending = press(surface, 'Save');
    editor.protocolPath = 'different.rp.json';
    finish({ ...editor.doc, title: 'Stale' });
    await pending;
    expect(redraw).not.toHaveBeenCalled();
    expect(editor.doc.title).toBe('Test');
  });

  it('opens a focused draft from the card, cancels cleanly and reveals saved answers in a folded group', async () => {
    const { view, documentBody, updateSpy } = createOptionOrderView();
    const editor = view as any;
    const surface = editor.surfaceEl as MockEl;
    editor.renderDocument();
    await press(surface, '▾ 1');
    await press(surface, '+');
    const row = documentBody.querySelector('.rp-answer-draft')!;
    expect(findAllByTag(row, 'input')[0]!.focus).toHaveBeenCalledOnce();
    await press(documentBody, 'Cancel');
    expect(documentBody.children).toHaveLength(0);
    expect(updateSpy).not.toHaveBeenCalled();
    expect(surface.querySelector('.rp-branch-fold')!._attrs['aria-expanded']).toBe('false');
    await press(surface, '+');
    findAllByTag(documentBody.querySelector('.rp-answer-draft')!, 'input')[0]!.value = 'New';
    await press(documentBody, 'Save');
    expect(updateSpy).toHaveBeenCalledOnce();
    editor.renderDocument();
    expect(surface.querySelector('.rp-branch-fold')!._text).toBe('▾ 2');
    expect(surface.querySelectorAll('.rp-protocol-editor-node')).toHaveLength(3);
  });

  it('collapses only the projection, including edges, even in a read-only library', async () => {
    const { view, updateSpy } = createOptionOrderView();
    const editor = view as any;
    const surface = editor.surfaceEl as MockEl;
    editor.libraryReadOnly = true;
    editor.renderDocument();
    expect(surface.querySelector('.rp-branch-add')).toBeNull();
    await press(surface, '▾ 1');
    expect(surface.querySelector('.rp-branch-fold')!.focus).toHaveBeenCalledOnce();
    expect(editor.svgEl.children).toHaveLength(0);
    expect(editor.doc.nodes).toHaveLength(2);
    expect(editor.doc.edges).toHaveLength(1);
    await press(surface, '▸ 1');
    expect(editor.svgEl.children).toHaveLength(1);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('highlights an answer chain up to the next question, restores keyboard focus after hover and clears on blur', () => {
    const { view } = createOptionOrderView();
    const editor = view as any;
    const doc = editor.doc as ProtocolDocumentV1;
    doc.nodes.push({ ...doc.nodes[0]!, id: 'next' }, { ...doc.nodes[1]!, id: 'end' });
    doc.edges.push({ id: 'e2', fromNodeId: 'node-a', toNodeId: 'next' }, { id: 'e3', fromNodeId: 'next', toNodeId: 'end' });
    editor.renderDocument();
    const fire = (id: string, type: string) => {
      const node = editor.nodeElementById.get(id) as MockEl;
      for (const handler of node._listeners.get(type) ?? []) handler({ target: node });
    };
    const active = () => (editor.svgEl as MockEl).querySelectorAll('.rp-branch-active').map(group => group._attrs['data-edge-id']);
    fire('node-q', 'focusin');
    expect(active()).toEqual(['e-a', 'e2']);
    expect(editor.nodeElementById.get('next').hasClass('rp-branch-active')).toBe(true);
    fire('end', 'mouseenter');
    expect(active()).toEqual(['e3']);
    fire('end', 'mouseleave');
    expect(active()).toEqual(['e-a', 'e2']);
    fire('node-q', 'focusout');
    expect(active()).toEqual([]);
  });

  it('saves a question and its new answers in one write and appends to existing option order', async () => {
    const { view, documentBody, updateSpy } = createOptionOrderView();
    (view as any).openEditModal((view as any).doc.nodes[0]);
    const settings = documentBody.querySelector('.rp-node-settings')!;
    expect(settings.hasClass('is-hidden')).toBe(true);
    await press(documentBody, 'Advanced');
    expect(settings.hasClass('is-hidden')).toBe(false);
    findAllByTag(documentBody, 'textarea')[0]!.value = 'Compare?';
    await press(documentBody, 'Add answer');
    await press(documentBody, 'Add answer');
    const [yes, skip] = documentBody.querySelectorAll('.rp-answer-draft');
    const label = findAllByTag(yes!, 'input')[0]!;
    expect(label.focus).toHaveBeenCalledOnce();
    label.value = 'Yes';
    findAllByTag(yes!, 'textarea')[0]!.value = 'Comparison available.';
    findAllByTag(skip!, 'input')[0]!.value = 'Skip';
    expect(updateSpy).not.toHaveBeenCalled();
    await press(documentBody, 'Save');
    expect(updateSpy).toHaveBeenCalledOnce();
    const doc = (view as any).doc as ProtocolDocumentV1;
    expect(doc.nodes[0]?.fields).toEqual({ questionText: 'Compare?', optionOrder: doc.edges.map(e => e.id) });
    expect(doc.nodes.slice(2).map(n => n.fields)).toEqual([
      { displayLabel: 'Yes', answerText: 'Comparison available.' }, { displayLabel: 'Skip', answerText: '' },
    ]);
    expect(doc.edges.slice(1).map(e => e.fromNodeId)).toEqual(['node-q', 'node-q']);
    expect(doc.edges.slice(1).map(e => e.label)).toEqual(['Yes', 'Skip']);
    expect(documentBody.children).toHaveLength(0);
  });

  it('validates empty drafts, allows removing them, and discards additions without writing', async () => {
    const { view, documentBody, updateSpy } = createOptionOrderView();
    (view as any).openEditModal((view as any).doc.nodes[0]);
    await press(documentBody, 'Add answer');
    await press(documentBody, 'Save');
    const row = documentBody.querySelector('.rp-answer-draft')!;
    expect(findAllByTag(row, 'input')[0]!.focus).toHaveBeenCalledTimes(2);
    await press(row, '×');
    expect(documentBody.querySelector('.rp-answer-draft')).toBeNull();
    await press(documentBody, 'Add answer');
    await press(documentBody, 'Cancel');
    await press(documentBody, 'Discard');
    expect(documentBody.children).toHaveLength(0);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  it('keeps new answers after a failed write and retries without duplicating them', async () => {
    const { view, documentBody, updateSpy } = createOptionOrderView();
    (view as any).openEditModal((view as any).doc.nodes[0]);
    await press(documentBody, 'Add answer');
    const row = documentBody.querySelector('.rp-answer-draft')!;
    findAllByTag(row, 'input')[0]!.value = 'Skip';
    updateSpy.mockRejectedValueOnce(new Error('Failed write'));
    await press(documentBody, 'Save');
    expect((view as any).doc.nodes).toHaveLength(2);
    expect((documentBody.querySelector('.rp-protocol-editor-modal-body') as any).inert).toBe(false);
    await press(documentBody, 'Save');
    expect((view as any).doc.nodes).toHaveLength(3);
    expect((view as any).doc.edges[1].label).toBe('Skip');
  });

  it('FR-6: appendEdgeIdToOptionOrder appends to a question optionOrder; no-op otherwise; immutable', () => {
    const nodes: ProtocolNodeRecord[] = [
      { id: 'q1', kind: 'question', x: 0, y: 0, width: 1, height: 1, fields: { questionText: 'Q', optionOrder: ['e1'] } },
      { id: 'a1', kind: 'answer', x: 0, y: 0, width: 1, height: 1, fields: { answerText: 'A' } },
    ];
    const updated = appendEdgeIdToOptionOrder(nodes, 'q1', 'e2');
    expect(updated[0]!.fields['optionOrder']).toEqual(['e1', 'e2']);
    expect(appendEdgeIdToOptionOrder(nodes, 'a1', 'e2')[0]!.fields['optionOrder']).toEqual(['e1']);
    const noOrder: ProtocolNodeRecord[] = [{ id: 'q2', kind: 'question', x: 0, y: 0, width: 1, height: 1, fields: { questionText: 'Q2' } }];
    expect(appendEdgeIdToOptionOrder(noOrder, 'q2', 'e3')[0]!.fields['optionOrder']).toBeUndefined();
    expect(updated).not.toBe(nodes);
    expect(updated[0]).not.toBe(nodes[0]);
    expect(nodes[0]!.fields['optionOrder']).toEqual(['e1']);
  });

  it('FR-6: creating a connected node appends the new edge id to an ordered question', async () => {
    const { view } = createOptionOrderView();
    (view as any).applyCreatedProtocolDocument = vi.fn((updated: ProtocolDocumentV1, id: string) => updated.nodes.find((n) => n.id === id) ?? null);
    (view as any).openEditModal = vi.fn();
    (view as any).addNodeAtWorldPoint('answer', 200, 200, { fromNodeId: 'node-q' });
    await new Promise((r) => setTimeout(r, 0));
    const doc = (view as any).doc as ProtocolDocumentV1;
    const newEdge = doc.edges.find((e) => e.fromNodeId === 'node-q' && e.toNodeId !== 'node-a');
    expect(newEdge).toBeDefined();
    expect(doc.nodes.find((n) => n.id === 'node-q')!.fields['optionOrder']).toEqual(['e-a', newEdge!.id]);
  });

  it.each(['outside', 'empty', 'port'])('scopes a connection drop to its own viewport: %s', destination => {
    const { view } = createOptionOrderView();
    const viewport = (view as any).viewportEl as MockEl;
    const port = (destination === 'outside' ? makeEl() : viewport).createDiv({ cls: 'rp-protocol-editor-port-input' });
    port.setAttr('data-node-id', 'node-a');
    const events = new Map<string, (event: Partial<MouseEvent>) => void>();
    Object.assign(document, {
      elementFromPoint: () => destination === 'empty' ? viewport : port,
      addEventListener: (name: string, handler: (event: Partial<MouseEvent>) => void) => events.set(name, handler),
      removeEventListener: (name: string) => events.delete(name),
    });
    if (destination === 'empty') port.remove();
    const finish = vi.spyOn(view as any, 'finishConnectionDrag').mockResolvedValue(undefined);
    const create = vi.spyOn(view as any, 'openNodePickerAtPointer').mockImplementation(() => {});
    const output = makeEl();
    (view as any).bindNodeControls((view as any).doc.nodes[0], makeEl(), makeEl(), output);
    for (const handler of output._listeners.get('mousedown') ?? []) handler({ button: 0, preventDefault() {}, stopPropagation() {} });
    events.get('mouseup')!({ clientX: 10, clientY: 20 });
    expect(finish).toHaveBeenCalledTimes(destination === 'port' ? 1 : 0);
    expect(create).toHaveBeenCalledTimes(destination === 'empty' ? 1 : 0);
    expect(events.size).toBe(0);
  });

  it('FR-6: finishConnectionDrag appends the new edge id to an ordered question', async () => {
    const { view } = createOptionOrderView();
    (view as any).doc.nodes.push({ id: 'node-a2', kind: 'answer', x: 0, y: 0, width: 1, height: 1, fields: { answerText: 'A2' } });
    await (view as any).finishConnectionDrag('node-q', 'node-a2');
    const doc = (view as any).doc as ProtocolDocumentV1;
    const newEdge = doc.edges.find((e) => e.fromNodeId === 'node-q' && e.toNodeId === 'node-a2');
    expect(newEdge).toBeDefined();
    expect(doc.nodes.find((n) => n.id === 'node-q')!.fields['optionOrder']).toEqual(['e-a', newEdge!.id]);
  });

  it('protects reordered chips and regards a reverse reorder as clean', () => {
    const { view, documentBody, updateSpy } = createOptionOrderView();
    const doc = (view as any).doc as ProtocolDocumentV1;
    doc.nodes.push({ id: 'node-a2', kind: 'answer', x: 0, y: 0, width: 1, height: 1, fields: { answerText: 'A2' } });
    doc.edges.push({ id: 'e-b', fromNodeId: 'node-q', toNodeId: 'node-a2' });
    (view as any).openEditModal(doc.nodes[0]);
    const reorder = () => {
      const chips = documentBody.querySelectorAll('.rp-option-order-chip');
      const dt = { store: {} as Record<string, string>, setData(k: string, v: string) { this.store[k] = v; }, getData(k: string) { return this.store[k] ?? ''; } };
      for (const handler of chips[0]!._listeners.get('dragstart') ?? []) handler({ dataTransfer: dt, preventDefault() {} });
      for (const handler of chips[1]!._listeners.get('drop') ?? []) handler({ dataTransfer: dt, preventDefault() {}, relatedTarget: null });
    };
    const clickCancel = () => {
      const cancel = findAllByTag(documentBody, 'button').find(b => b._text === 'Cancel')!;
      for (const handler of cancel._listeners.get('click') ?? []) handler({ target: cancel });
    };
    reorder(); clickCancel();
    expect(findAllByClass(documentBody, 'rp-protocol-editor-dirty-confirm')).toHaveLength(1);
    clickCancel(); reorder(); clickCancel();
    expect(documentBody.children).toHaveLength(0);
    expect(updateSpy).not.toHaveBeenCalled();
    expect(doc.nodes[0]!.fields['optionOrder']).toEqual(['e-a']);
  });

  it('FR-5: dragging a chip and saving rewrites optionOrder; reopening shows the same order', async () => {
    const { view, documentBody } = createOptionOrderView();
    (view as any).doc.nodes.push({ id: 'node-a2', kind: 'answer', x: 300, y: 200, width: 200, height: 80, text: 'A2', fields: { answerText: 'A2' } });
    (view as any).doc.edges.push({ id: 'e-b', fromNodeId: 'node-q', toNodeId: 'node-a2' });
    (view as any).doc.nodes.find((n: ProtocolNodeRecord) => n.id === 'node-q').fields['optionOrder'] = ['e-a', 'e-b'];

    (view as any).openEditModal((view as any).doc.nodes.find((n: ProtocolNodeRecord) => n.id === 'node-q'));
    let chips = documentBody.querySelectorAll('.rp-option-order-chip');
    expect(chips.length).toBe(2);
    // DOM order is [e-a (idx 0), e-b (idx 1)]. Drag e-a onto e-b: from=0 → to=1 → [e-b, e-a].
    const dt = { store: {} as Record<string, string>, setData(k: string, v: string) { this.store[k] = v; }, getData(k: string) { return this.store[k] ?? ''; } };
    for (const h of chips[0]!._listeners.get('dragstart') ?? []) h({ dataTransfer: dt, preventDefault() {} });
    for (const h of chips[1]!._listeners.get('drop') ?? []) h({ dataTransfer: dt, preventDefault() {}, relatedTarget: null });

    const saveBtn = findAllByTag(documentBody, 'button').find((b) => b._text === 'Save')!;
    for (const handler of saveBtn._listeners.get('click') ?? []) await handler({});

    const persisted = (view as any).doc as ProtocolDocumentV1;
    expect(persisted.nodes.find((n) => n.id === 'node-q')!.fields['optionOrder']).toEqual(['e-b', 'e-a']);

    // Reopen: chips in DOM order reflect the persisted optionOrder (e-b→A2, e-a→A).
    (view as any).openEditModal((view as any).doc.nodes.find((n: ProtocolNodeRecord) => n.id === 'node-q'));
    chips = documentBody.querySelectorAll('.rp-option-order-chip');
    expect(chips.map((c) => c.querySelector('.rp-option-order-chip-label')?._text)).toEqual(['A2', 'A']);
  });
});

describe('ProtocolEditorView: start-point custom label + free-text answer badge', () => {
  let savedWindow: unknown;
  let savedRAF: unknown;
  let savedDocument: unknown;
  beforeEach(() => {
    savedWindow = (globalThis as any).window;
    savedRAF = (globalThis as any).requestAnimationFrame;
    savedDocument = (globalThis as any).document;
    (globalThis as any).window = globalThis;
    (globalThis as any).requestAnimationFrame = (cb: FrameRequestCallback) => { cb(0); return 0; };
  });
  afterEach(() => {
    (globalThis as any).window = savedWindow;
    (globalThis as any).requestAnimationFrame = savedRAF;
    (globalThis as any).document = savedDocument;
  });

  function createStartPointView(node: ProtocolNodeRecord): {
    view: ProtocolEditorView; documentBody: MockEl; surfaceEl: MockEl; updateSpy: ReturnType<typeof vi.fn>;
  } {
    const documentBody = makeEl('body');
    (globalThis as any).document = { body: documentBody, activeElement: null };

    const holder: { view: ProtocolEditorView | null } = { view: null };
    const updateSpy = vi.fn(async (_path: string, mutator: (doc: ProtocolDocumentV1) => ProtocolDocumentV1): Promise<ProtocolDocumentV1> => {
      const current = (holder.view as any).doc as ProtocolDocumentV1;
      const updated = mutator(current);
      (holder.view as any).doc = updated;
      return updated;
    });

    const mockPlugin = {
      i18n: { t },
      settings: { snippetFolderPath: '.radiprotocol/snippets' },
      protocolDocumentStore: { update: updateSpy },
    } as any;

    const view = new ProtocolEditorView({} as any, mockPlugin);
    holder.view = view;

    const surfaceEl = makeEl('div');
    (view as any).surfaceEl = surfaceEl;
    (view as any).svgEl = makeEl('svg');
    (view as any).viewportEl = makeEl('div');
    (view as any).rootEl = makeEl('div');
    (view as any).protocolPath = 'test.rp.json';
    (view as any).zoom = 1;
    (view as any).loadProtocol = vi.fn(async () => {});

    const doc: ProtocolDocumentV1 = {
      schema: 'radiprotocol.protocol',
      version: 1,
      id: 'test-doc',
      title: 'Test Protocol',
      createdAt: '2025-01-01T00:00:00Z',
      updatedAt: '2025-01-01T00:00:00Z',
      nodes: [node],
      edges: [],
    };
    (view as any).doc = doc;

    return { view, documentBody, surfaceEl, updateSpy };
  }

  function findStartCheckbox(root: MockEl): MockEl | undefined {
    return findAllByTag(root, 'input').filter((i) => i._attrs['type'] === 'checkbox')
      .find((c) => c.parent?.children.some((ch) =>
        ch.tagName === 'SPAN' && ch._text === 'Start point'));
  }

  function findStartLabelInput(root: MockEl): MockEl | undefined {
    return findAllByTag(root, 'input')
      .find((i) => i._attrs['type'] === 'text' && i.parent?.children.some((ch) =>
        ch.tagName === 'LABEL' && ch._text === 'Custom label for the “start from node” picker'));
  }

  function findButtonByText(root: MockEl, text: string): MockEl | undefined {
    return findAllByTag(root, 'button').find((b) => b._text === text);
  }

  it('hides the custom label input while the start checkbox is off and reveals it when checked', () => {
    const { view, documentBody } = createStartPointView({
      id: 'a1', kind: 'answer', x: 0, y: 0, width: 100, height: 50,
      fields: { answerText: 'Body' },
    });
    (view as any).openEditModal((view as any).doc.nodes[0]);

    const startCheckbox = findStartCheckbox(documentBody);
    expect(startCheckbox).toBeDefined();
    const labelInput = findStartLabelInput(documentBody);
    expect(labelInput).toBeDefined();
    expect((startCheckbox as any).checked).toBe(false);
    expect(labelInput!.parent!.classList.has('is-hidden')).toBe(true);

    (startCheckbox as any).checked = true;
    for (const handler of startCheckbox!._listeners.get('change') ?? []) handler({});
    expect(labelInput!.parent!.classList.has('is-hidden')).toBe(false);

    (startCheckbox as any).checked = false;
    for (const handler of startCheckbox!._listeners.get('change') ?? []) handler({});
    expect(labelInput!.parent!.classList.has('is-hidden')).toBe(true);
  });

  it('persists a non-blank custom label only while the start point is enabled', async () => {
    const { view, documentBody, updateSpy } = createStartPointView({
      id: 'q1', kind: 'question', x: 0, y: 0, width: 100, height: 50,
      fields: { questionText: 'Where?' },
    });
    (view as any).openEditModal((view as any).doc.nodes[0]);

    const startCheckbox = findStartCheckbox(documentBody)!;
    (startCheckbox as any).checked = true;
    for (const handler of startCheckbox._listeners.get('change') ?? []) handler({});
    findStartLabelInput(documentBody)!.value = '  My entry  ';

    const saveBtn = findButtonByText(documentBody, 'Save')!;
    for (const handler of saveBtn._listeners.get('click') ?? []) await handler({});

    expect(updateSpy).toHaveBeenCalledTimes(1);
    const persisted = (view as any).doc as ProtocolDocumentV1;
    expect(persisted.nodes[0]!.fields['startPointEnabled']).toBe(true);
    expect(persisted.nodes[0]!.fields['startPointLabel']).toBe('My entry');
  });

  it('drops the custom label when the start checkbox is saved unchecked', async () => {
    const { view, documentBody } = createStartPointView({
      id: 'q1', kind: 'question', x: 0, y: 0, width: 100, height: 50,
      fields: { questionText: 'Where?', startPointEnabled: true, startPointLabel: 'Old entry' },
    });
    (view as any).openEditModal((view as any).doc.nodes[0]);

    const startCheckbox = findStartCheckbox(documentBody)!;
    expect((startCheckbox as any).checked).toBe(true);
    // The stored label is restored into the input.
    expect(findStartLabelInput(documentBody)!.value).toBe('Old entry');

    (startCheckbox as any).checked = false;
    const saveBtn = findButtonByText(documentBody, 'Save')!;
    for (const handler of saveBtn._listeners.get('click') ?? []) await handler({});

    const persisted = (view as any).doc as ProtocolDocumentV1;
    expect(persisted.nodes[0]!.fields['startPointEnabled']).toBeUndefined();
    expect(persisted.nodes[0]!.fields['startPointLabel']).toBeUndefined();
  });

  it('renderDocument renders a free-text badge on an Answer with freeText enabled', () => {
    const { view, surfaceEl } = createStartPointView({
      id: 'a1', kind: 'answer', x: 0, y: 0, width: 100, height: 50,
      fields: { answerText: 'Body', freeText: true },
    });
    (view as any).renderDocument();

    const badges = findAllByClass(surfaceEl, 'rp-protocol-editor-node-free-text-badge');
    expect(badges.length).toBe(1);
    expect(badges[0]!._attrs['aria-label']).toBe('Free-text answer');
  });

  it('renderDocument omits the free-text badge on preset Answers and other kinds', () => {
    const { view, surfaceEl } = createStartPointView({
      id: 'a1', kind: 'answer', x: 0, y: 0, width: 100, height: 50,
      fields: { answerText: 'Body' },
    });
    (view as any).renderDocument();
    expect(findAllByClass(surfaceEl, 'rp-protocol-editor-node-free-text-badge')).toHaveLength(0);

    const second = createStartPointView({
      id: 'q1', kind: 'question', x: 0, y: 0, width: 100, height: 50,
      fields: { questionText: 'Q', freeText: true },
    });
    (second.view as any).renderDocument();
    expect(findAllByClass(second.surfaceEl, 'rp-protocol-editor-node-free-text-badge')).toHaveLength(0);
  });
});
