import { ItemView, MarkdownView, type TFile, type View, type Workspace, type WorkspaceLeaf } from 'obsidian';
import { PluginMenuView } from './plugin-menu-view';
import { SidebarRunnerView } from './sidebar-runner-view';

interface NoteEditor {
  view: MarkdownView;
  file: TFile;
}

/** Transfers focus without changing a note's mode, selection, or contents. */
export class WorkspaceFocusSwitch {
  private lastNote: NoteEditor | null = null;
  private switching = false;

  constructor(
    private readonly workspace: Workspace,
    private readonly findRunner: (file: TFile) => WorkspaceLeaf | undefined,
    private readonly findMenu: () => Promise<WorkspaceLeaf | null>,
  ) {}

  remember(view: unknown): void {
    if (view instanceof MarkdownView) {
      this.lastNote = view.file !== null ? { view, file: view.file } : null;
    }
  }

  check(checking: boolean): boolean {
    const source = this.workspace.getActiveViewOfType(ItemView);
    if (source === null) return false;
    const doc = source.containerEl.ownerDocument;
    if (doc !== this.workspace.containerEl.ownerDocument) return false;
    const initialFocus = doc.activeElement;
    // Floating Runner isn't a workspace leaf: Obsidian may still report the
    // note behind it as active even when the floating panel owns keyboard input.
    if (initialFocus?.closest('.rp-inline-runner-container')) return false;

    const canContinue = (destination: View): boolean => {
      const focused = doc.activeElement;
      return this.workspace.getActiveViewOfType(ItemView) === source
        && destination.containerEl.ownerDocument === doc
        // Revealing a tab or closing the command palette can leave focus on body.
        && (focused === initialFocus || focused === null || focused === doc.body);
    };

    let transfer: () => Promise<void>;
    if (source instanceof MarkdownView && source.file !== null && source.getMode() === 'source') {
      const file = source.file;
      transfer = async () => {
        this.remember(source);
        const runner = this.findRunner(file);
        if (runner?.view instanceof SidebarRunnerView && runner.view.boundNote === file && !runner.view.isClosed
          && runner.view.toggleIntegratedFocus(source)) return;
        const leaf = runner?.view instanceof SidebarRunnerView && runner.view.boundNote === file && !runner.view.isClosed
          ? runner : await this.findMenu();
        if (leaf === null || !canContinue(leaf.view)) return;
        await this.workspace.revealLeaf(leaf);
        const view = leaf.view;
        if (source.file !== file || source.getMode() !== 'source' || !canContinue(view) || !view.containerEl.isConnected) return;
        if (view instanceof PluginMenuView || (view instanceof SidebarRunnerView && view.boundNote === file && !view.isClosed)) {
          this.workspace.setActiveLeaf(leaf, { focus: false });
          view.focusForKeyboard();
        }
      };
    } else if (source instanceof SidebarRunnerView || source instanceof PluginMenuView) {
      const file = source instanceof SidebarRunnerView ? source.boundNote : this.lastNote?.file;
      const note = this.findNote(file, doc, source instanceof SidebarRunnerView);
      if (note === null) return false;
      transfer = async () => {
        await this.workspace.revealLeaf(note.leaf);
        if (note.leaf.view !== note || !this.isEditorFor(note.leaf, file) || !canContinue(note) || !note.containerEl.isConnected) return;
        this.workspace.setActiveLeaf(note.leaf, { focus: false });
        note.editor.focus();
      };
    } else {
      return false;
    }
    if (!checking && !this.switching) {
      this.switching = true;
      void transfer().catch(error => {
        console.error('[Protocol Former] Could not switch workspace focus', error);
      }).finally(() => { this.switching = false; });
    }
    return true;
  }

  private findNote(file: TFile | null | undefined, document: Document, allowOtherSplit: boolean): MarkdownView | null {
    if (!file) return null;
    const leaves = this.workspace.getLeavesOfType('markdown');
    const remembered = this.lastNote?.view;
    if (this.lastNote?.file === file && remembered && leaves.includes(remembered.leaf)
      && remembered.leaf.view === remembered && this.isEditorFor(remembered.leaf, file)
      && remembered.containerEl.ownerDocument === document) return remembered;
    if (!allowOtherSplit) return null;
    const leaf = leaves.find(leaf => this.isEditorFor(leaf, file) && leaf.view.containerEl.ownerDocument === document);
    return leaf?.view instanceof MarkdownView ? leaf.view : null;
  }

  private isEditorFor(leaf: WorkspaceLeaf, file: TFile | null | undefined): boolean {
    return leaf.view instanceof MarkdownView && leaf.view.file === file && leaf.view.getMode() === 'source';
  }
}
