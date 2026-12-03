import { ItemView, MarkdownView, TFile, WorkspaceLeaf, type Workspace } from 'obsidian';
import { describe, expect, it, vi } from 'vitest';
import type RadiProtocolPlugin from '../../main';
import { PluginMenuView } from '../../views/plugin-menu-view';
import { SidebarRunnerView } from '../../views/sidebar-runner-view';
import { WorkspaceFocusSwitch } from '../../views/workspace-focus-switch';

const tick = () => new Promise(resolve => setTimeout(resolve, 0));

function setup() {
  const doc = { activeElement: null as Element | null };
  const containerEl = { ownerDocument: doc, isConnected: true };
  const leaves: WorkspaceLeaf[] = [];
  let active: ItemView | null = null;
  const workspace = {
    containerEl,
    getActiveViewOfType: vi.fn(() => active),
    getLeavesOfType: vi.fn(() => leaves),
    revealLeaf: vi.fn(async (_leaf: WorkspaceLeaf) => {}),
    setActiveLeaf: vi.fn((leaf: WorkspaceLeaf) => { active = leaf.view as ItemView; }),
  };
  const plugin = {} as RadiProtocolPlugin;
  const menuLeaf = new WorkspaceLeaf();
  const menu = new PluginMenuView(menuLeaf, plugin);
  const focusMenu = vi.fn();
  Object.assign(menu, { containerEl, focusForKeyboard: focusMenu });
  menuLeaf.view = menu;
  const findMenu = vi.fn(async () => menuLeaf);
  const runners = new Map<string, WorkspaceLeaf>();
  const toggle = new WorkspaceFocusSwitch(workspace as unknown as Workspace, file => runners.get(file.path), findMenu);

  function note(file: TFile, mode = 'source') {
    const leaf = new WorkspaceLeaf();
    const focus = vi.fn();
    const view = Object.assign(new MarkdownView(leaf), { leaf, file, containerEl, getMode: () => mode, editor: { focus } });
    leaf.view = view;
    leaves.push(leaf);
    return { leaf, view, focus };
  }
  function sidebar(file: TFile) {
    const leaf = new WorkspaceLeaf();
    const view = new SidebarRunnerView(leaf, plugin);
    const focus = vi.fn();
    Object.defineProperty(view, 'boundNote', { value: file });
    Object.assign(view, { containerEl, focusForKeyboard: focus });
    leaf.view = view;
    runners.set(file.path, leaf);
    return { leaf, view, focus };
  }
  return {
    workspace, menuLeaf, menu, focusMenu, findMenu, toggle, leaves, doc, note, sidebar,
    activate: (view: ItemView | null) => { active = view; },
  };
}

const file = (name: string) => Object.assign(new TFile(), { path: `${name}.md` });

describe('workspace focus switch', () => {
  it('reveals only the Runner bound to the current editor and returns to the exact split', async () => {
    const h = setup();
    const a = file('a');
    const otherSplit = h.note(a);
    const original = h.note(a);
    const runner = h.sidebar(a);
    const unrelated = h.sidebar(file('b'));
    h.activate(original.view);
    expect(h.toggle.check(true)).toBe(true);
    expect(h.workspace.revealLeaf).not.toHaveBeenCalled();
    expect(h.toggle.check(false)).toBe(true);
    await tick();
    expect(h.workspace.revealLeaf).toHaveBeenLastCalledWith(runner.leaf);
    expect(h.workspace.setActiveLeaf).toHaveBeenLastCalledWith(runner.leaf, { focus: false });
    expect(runner.focus).toHaveBeenCalledOnce();
    expect(unrelated.focus).not.toHaveBeenCalled();
    expect(h.findMenu).not.toHaveBeenCalled();
    expect(h.toggle.check(false)).toBe(true);
    await tick();
    expect(h.workspace.setActiveLeaf).toHaveBeenLastCalledWith(original.leaf, { focus: false });
    expect(original.focus).toHaveBeenCalledOnce();
    expect(otherSplit.focus).not.toHaveBeenCalled();
  });

  it('uses the persistent menu when this note has no matching session and goes back', async () => {
    const h = setup();
    const source = h.note(file('note'));
    h.sidebar(file('different'));
    h.activate(source.view);
    h.toggle.check(false);
    await tick();
    expect(h.findMenu).toHaveBeenCalledOnce();
    expect(h.workspace.setActiveLeaf).toHaveBeenLastCalledWith(h.menuLeaf, { focus: false });
    expect(h.focusMenu).toHaveBeenCalledOnce();
    h.toggle.check(false);
    await tick();
    expect(source.focus).toHaveBeenCalledOnce();
  });

  it('can return from a manually focused Runner only to its still-open editable bound note', async () => {
    const h = setup();
    const bound = file('bound');
    const reading = h.note(bound, 'preview');
    const other = h.note(file('other'));
    const runner = h.sidebar(bound);
    h.toggle.remember(other.view);
    h.activate(runner.view);
    expect(h.toggle.check(false)).toBe(false);
    const editable = h.note(bound);
    expect(h.toggle.check(false)).toBe(true);
    await tick();
    expect(editable.focus).toHaveBeenCalledOnce();
    expect(other.focus).not.toHaveBeenCalled();
    expect(reading.focus).not.toHaveBeenCalled();
  });

  it('does not return from the menu to a replaced or closed note', () => {
    const h = setup();
    const source = h.note(file('first'));
    h.toggle.remember(source.view);
    h.activate(h.menu);
    expect(h.toggle.check(true)).toBe(true);
    source.view.file = file('replaced');
    expect(h.toggle.check(false)).toBe(false);
    h.toggle.remember(source.view);
    h.leaves.length = 0;
    expect(h.toggle.check(false)).toBe(false);
  });

  it('does not return to an earlier note when the most recent note is in reading mode', () => {
    const h = setup();
    h.toggle.remember(h.note(file('editable')).view);
    h.toggle.remember(h.note(file('reading'), 'preview').view);
    h.activate(h.menu);
    expect(h.toggle.check(false)).toBe(false);
  });

  it('leaves floating Runner inputs alone', () => {
    const h = setup();
    const source = h.note(file('note'));
    h.activate(source.view);
    h.doc.activeElement = { closest: (selector: string) => selector === '.rp-inline-runner-container' ? {} : null } as Element;
    expect(h.toggle.check(false)).toBe(false);
    expect(h.findMenu).not.toHaveBeenCalled();
  });

  it('does not reclaim focus if the user moved elsewhere while the target was being revealed', async () => {
    const h = setup();
    const source = h.note(file('note'));
    const next = h.note(file('next'));
    const runner = h.sidebar(source.view.file);
    h.activate(source.view);
    h.workspace.revealLeaf.mockImplementation(async () => { h.activate(next.view); });
    expect(h.toggle.check(false)).toBe(true);
    await tick();
    expect(runner.focus).not.toHaveBeenCalled();
  });

  it('does not reclaim focus from a different control inside the same workspace leaf', async () => {
    const h = setup();
    const target = file('note');
    const source = h.note(target);
    const runner = h.sidebar(target);
    h.activate(source.view);
    h.workspace.revealLeaf.mockImplementation(async () => {
      h.doc.activeElement = { closest: () => null } as unknown as Element;
    });
    expect(h.toggle.check(false)).toBe(true);
    await tick();
    expect(runner.focus).not.toHaveBeenCalled();
  });

  it('does not reveal a sidebar in another window', () => {
    const h = setup();
    const source = h.note(file('note'));
    Object.assign(source.view, { containerEl: { ownerDocument: {} } });
    h.activate(source.view);
    expect(h.toggle.check(false)).toBe(false);
    expect(h.findMenu).not.toHaveBeenCalled();
  });
});
