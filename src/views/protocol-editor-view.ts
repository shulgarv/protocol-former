import { ItemView, Notice, TFile, WorkspaceLeaf } from 'obsidian';
// Slice 8 — library-managed protocols are read-only.
import { isLibraryManagedPath } from '../library/library-paths';
import type RadiProtocolPlugin from '../main';
import { type ProtocolDocumentV1, type ProtocolEdgeRecord, type ProtocolNodeRecord } from '../protocol/protocol-document';
import { openSelfCheckModal } from './protocol-editor/self-check-modal';
import { openConclusionDraftModal } from './protocol-editor/conclusion-draft-modal';
import { openEdgeEditModal } from './protocol-editor/edge-edit-modal';
import type { TemplateModalHost } from './protocol-editor/template-modal';
import type { RPNodeKind } from '../graph/graph-model';
import { createModalBackdropCloseGuard } from './protocol-editor/modal-backdrop';
import { applyNodeEdit } from './protocol-editor/node-edit';
import { applyInlineEdit, reserveCardSpace, scenarioGroups, scenarioOverview } from './protocol-editor/scenario';
import { editOnCard, mountScenarioCard } from './protocol-editor/scenario-card';
import { BranchHighlight, mountQuestionActions } from './protocol-editor/branch-controls';
import { projectBranches, visibleBranches } from './protocol-editor/branch-projection';
import { openNodeEditModal, type NodeEditOptions } from './protocol-editor/node-edit-modal';
import { createEditorShell } from './protocol-editor/editor-shell';
import { renderEditorNode, nodeTitle } from './protocol-editor/node-renderer';
import { renderEditorEdges, updateEditorEdgePaths } from './protocol-editor/edge-renderer';
import { ProtocolEditorDocumentOwner, type EditorDocumentLease } from './protocol-editor-document-owner';
import { layoutProtocolNodes } from './protocol-editor/auto-layout';
import {
  applyEdgeEdit,
  canCreateProtocolEditorEdge,
  createEditorEdge,
  removeProtocolEditorEdge,
} from './protocol-editor/edge-rules';
import {
  clampProtocolEditorZoom,
  DEFAULT_NODE_HEIGHT,
  DEFAULT_NODE_WIDTH,
  DEFAULT_VIEWPORT_HEIGHT,
  DEFAULT_VIEWPORT_WIDTH,
  documentNodeRect,
  normalizeNodeSize,
  outputPortSide,
  portAnchor,
  PROTOCOL_EDITOR_ORIGIN_X,
  PROTOCOL_EDITOR_ORIGIN_Y,
  surfaceToWorld,
  worldToSurface,
  type LayoutDirection,
  type Point,
  type Rect,
  type Size,
} from './protocol-editor/geometry';
import { ProtocolEditorMinimap } from './protocol-editor/minimap';
import { captureGestures } from './protocol-editor/pointer-gesture';
import { bindNodeGestures } from './protocol-editor/node-gestures';
import { bindConnectionDrag } from './protocol-editor/connection-drag';
import { bindViewportControls } from './protocol-editor/viewport-controls';
import { appendEdgeIdToOptionOrder, createEditorNode, edgeUid, NODE_KIND_DEFAULTS } from './protocol-editor/node-creation';

export { appendEdgeIdToOptionOrder };
export { nodeKindToken, defaultColorForProtocolEditorNodeKind, nodeTitle } from './protocol-editor/node-renderer';

export const PROTOCOL_EDITOR_VIEW_TYPE = 'radiprotocol-protocol-editor';

/** Throw a consistent error when the protocol file is no longer in the vault. */
export function protocolMissingFileError(): never {
	throw new Error('Protocol file disappeared');
}

interface ProtocolEditorCreateNodeOptions {
  fromNodeId?: string;
  onEditModalOpened?: () => void;
  onCreateAbandoned?: () => void;
  onCreateFailed?: () => void;
}

function protocolEditorLayoutDirectionFromDocument(doc: ProtocolDocumentV1): LayoutDirection {
  return doc.layoutDirection === 'TB' ? 'TB' : 'LR';
}

const EDITABLE_NODE_KINDS: RPNodeKind[] = ['start', 'question', 'answer', 'snippet'];

export function fieldsForProtocolEditorNodeKind(kind: RPNodeKind | null): Record<string, unknown> {
  if (kind === null) return {};
  return { ...(NODE_KIND_DEFAULTS[kind]?.fields ?? {}) };
}

export class ProtocolEditorView extends ItemView {
  private readonly plugin: RadiProtocolPlugin;
  private protocolPath: string | null = null;
  // Slice 8 — true when the loaded protocol lives under the managed library
  // subtree; every mutating entry point is guarded via isLibraryReadOnly().
  private libraryReadOnly = false;
  private doc: ProtocolDocumentV1 | null = null;
  private viewportEl: HTMLElement | null = null;
  private surfaceEl: HTMLElement | null = null;
  private svgEl: SVGSVGElement | null = null;
  private minimap: ProtocolEditorMinimap | null = null;
  private readonly nodeElementById = new Map<string, HTMLElement>();
  private scenarioMode = false;
  private scenario?: ReturnType<typeof scenarioGroups>;
  private readonly scenarioPorts = new Map<string, HTMLElement>();
  private readonly cardShifts = new Map<string, number>();
  private readonly foldedQuestions = new Set<string>();
  private hiddenNodes = new Set<string>();
  private highlight = new BranchHighlight(this.nodeElementById);
  private readonly liveNodeGeometryById = new Map<string, Rect>();
  private viewportSaveTimer: number | null = null;
  private layoutDirection: LayoutDirection = 'LR';
  private zoom: number = 1;
  private loadGeneration = 0;
  private readonly documentOwner: ProtocolEditorDocumentOwner;

  constructor(leaf: WorkspaceLeaf, plugin: RadiProtocolPlugin) {
    super(leaf);
    this.plugin = plugin;
    this.documentOwner = new ProtocolEditorDocumentOwner(
      plugin.protocolDocumentStore,
      () => ({ path: this.protocolPath, generation: this.loadGeneration, readOnly: this.libraryReadOnly }),
      () => { ++this.loadGeneration; this.clearPendingViewportSave(); },
    );
  }

  getViewType(): string { return PROTOCOL_EDITOR_VIEW_TYPE; }
  getDisplayText(): string { return this.plugin.i18n.t('protocolEditor.displayText'); }
  getIcon(): string { return 'workflow'; }

  async onOpen(): Promise<void> {
    this.documentOwner.open();
    this.renderShell();
  }

  async onClose(): Promise<void> {
    this.documentOwner.close();
    this.clearPendingViewportSave();
    this.viewportEl = null;
    this.surfaceEl = null;
    this.svgEl = null;
    this.minimap = null;
    this.doc = null;
    this.foldedQuestions.clear();
    this.scenario = undefined;
    this.scenarioPorts.clear();
    this.cardShifts.clear();
    this.hiddenNodes.clear();
    this.highlight.resetEdges();
    this.protocolPath = null;
    this.libraryReadOnly = false;
    this.nodeElementById.clear();
    this.liveNodeGeometryById.clear();
    document.body.removeClass('rp-protocol-editor-drag-active');
    document.body.removeClass('rp-protocol-editor-resize-active');
  }

  refreshIfOpen(path: string): void {
    const lease = this.documentOwner.capture();
    if (lease?.path === path) void this.loadProtocol(path, lease);
  }

  async loadProtocol(protocolPath: string, refreshLease?: EditorDocumentLease): Promise<void> {
    const file = this.app.vault.getAbstractFileByPath(protocolPath);
    if (!(file instanceof TFile) || !file.path.endsWith('.rp.json')) {
      new Notice(this.plugin.i18n.t('protocolEditor.notProtocolFile'));
      return;
    }

    try {
      const result = await this.documentOwner.load(file.path, (doc) => {
        if (file.path !== this.protocolPath) this.foldedQuestions.clear();
        this.protocolPath = file.path;
        this.libraryReadOnly = isLibraryManagedPath(file.path, this.plugin.settings.protocolFolderPath);
        this.doc = doc;
        this.layoutDirection = protocolEditorLayoutDirectionFromDocument(doc);
        this.zoom = clampProtocolEditorZoom(doc.viewport?.zoom ?? 1);
        this.renderShell();
        this.renderDocument();
      }, refreshLease);
      if (result === 'failed') {
        this.renderShell();
        this.renderDocument();
        new Notice(this.plugin.i18n.t('protocolEditor.loadFailed'));
      }
    } catch (error) {
      this.renderShell();
      this.renderDocument();
      console.error('[Protocol Former] Protocol Editor load failed:', error);
      new Notice(this.plugin.i18n.t('protocolEditor.loadFailed'));
    }
  }

  /** Slice 8 — library-managed protocols are read-only. Returns true (and shows
   *  a Notice) when the loaded protocol lives under the managed library subtree,
   *  so every mutating entry point can early-return with a single guard. */
  private isLibraryReadOnly(): boolean {
    if (this.libraryReadOnly) {
      new Notice(this.plugin.i18n.t('library.readOnlyNotice'));
      return true;
    }
    return false;
  }

  private renderShell(): void {
    const container = this.containerEl.children[1] as HTMLElement | undefined;
    if (container === undefined) return;
    const shell = createEditorShell(
      container, this.plugin.i18n.t.bind(this.plugin.i18n), this.doc?.title ?? null, this.libraryReadOnly, this.zoom,
      {
        selfCheck: () => this.openSelfCheckModal(),
        conclusion: () => this.openConclusionDraftModal(),
        layout: direction => this.autoLayoutNodes(direction),
        scenarioMode: this.scenarioMode,
        toggleScenario: () => {
          this.scenarioMode = !this.scenarioMode;
          this.renderDocument();
          return this.scenarioMode;
        },
      },
    );
    this.viewportEl = shell.viewport;
    this.surfaceEl = shell.surface;
    this.svgEl = shell.svg;
    this.minimap = shell.minimap;
    this.applyZoom();
    this.bindViewportControls();
    this.bindMinimapControls();
    this.restoreViewportState();
  }

  private createProtocolEditorNode(kind: RPNodeKind | null, x: number, y: number): ProtocolNodeRecord {
    const text = kind !== null && kind !== 'start' ? this.plugin.i18n.t(`protocolEditor.defaultNodeText.${kind}`) : undefined;
    return createEditorNode(kind, x, y, text);
  }

  private addNodeAtWorldPoint(
    kind: RPNodeKind | null,
    x: number,
    y: number,
    options: ProtocolEditorCreateNodeOptions = {},
  ): void {
    if (this.doc === null || this.protocolPath === null) {
      options.onCreateAbandoned?.();
      return;
    }
    if (this.isLibraryReadOnly()) { options.onCreateAbandoned?.(); return; }

    const newNode = this.createProtocolEditorNode(kind, x, y);
    const owner = this.documentOwner.capture();
    if (owner === null) { options.onCreateAbandoned?.(); return; }

    void this.documentOwner.update(owner, (existing) => {
      if (existing === null) protocolMissingFileError();
      const baseNodes = [...existing.nodes, newNode];
      const { fromNodeId } = options;
      const next = { ...existing, nodes: baseNodes, viewport: this.currentViewportState(), updatedAt: new Date().toISOString() };
      if (fromNodeId === undefined || canCreateProtocolEditorEdge(existing.edges, fromNodeId, newNode.id) !== 'ok') {
        return next;
      }
      const edge = createEditorEdge(edgeUid(), fromNodeId, newNode.id, baseNodes);
      return {
        ...next,
        nodes: appendEdgeIdToOptionOrder(baseNodes, fromNodeId, edge.id),
        edges: [...existing.edges, edge],
      };
    }).then((updated) => {
      try {
        if (updated === null || !this.documentOwner.isCurrent(owner)) {
          options.onCreateAbandoned?.();
          return;
        }
        const createdNode = this.applyCreatedProtocolDocument(updated, newNode.id) ?? newNode;
        this.openEditModal(createdNode, { autofocusFirstTextField: true });
        options.onEditModalOpened?.();
        new Notice(this.plugin.i18n.t('protocolEditor.nodeCreated'));
      } catch (err) {
        console.error('[Protocol Former] Failed to update Protocol Editor UI after creating node:', err);
        options.onCreateFailed?.();
        new Notice(this.plugin.i18n.t('protocolEditor.saveFailed', { error: String(err) }));
      }
    }, (err) => {
      options.onCreateFailed?.();
      new Notice(this.plugin.i18n.t('protocolEditor.saveFailed', { error: String(err) }));
    });
  }

  private openNodeKindPickerAtWorldPoint(x: number, y: number, fromNodeId?: string): void {
    if (this.doc === null || this.protocolPath === null) return;
    if (this.isLibraryReadOnly()) return;
    const owner = this.documentOwner.capture();
    if (owner === null) return;
    const t = this.plugin.i18n.t.bind(this.plugin.i18n);
    const modalEl = document.body.createDiv({ cls: 'rp-protocol-editor-modal-backdrop' });
    const modal = modalEl.createDiv({ cls: 'rp-protocol-editor-modal rp-protocol-editor-node-kind-modal' });
    const header = modal.createDiv({ cls: 'rp-protocol-editor-modal-header' });
    header.createEl('h3', { text: t('protocolEditor.chooseNodeType') });
    const closeBtn = header.createEl('button', { cls: 'rp-protocol-editor-modal-close', text: '✕', attr: { 'aria-label': t('protocolEditor.close') } });
    let isCreating = false;
    const disposeModal = this.documentOwner.own(owner, () => modalEl.remove());
    const closeModal = (options?: { restoreFocus?: boolean }) => {
      disposeModal();
      if (options?.restoreFocus !== false && this.documentOwner.isCurrent(owner)) this.restoreEditorFocus();
    };
    const setCreating = (busy: boolean) => {
      isCreating = busy;
      modalEl.toggleClass('is-saving', busy);
      modalEl.querySelectorAll('button').forEach(button => { button.disabled = busy; });
    };
    closeBtn.addEventListener('click', () => {
      if (isCreating) return;
      closeModal();
    });

    const body = modal.createDiv({ cls: 'rp-protocol-editor-modal-body' });
    const grid = body.createDiv({ cls: 'rp-protocol-editor-node-kind-grid' });
    const hasStart = this.doc.nodes.some(node => node.kind === 'start');
    const availableKinds = hasStart
      ? EDITABLE_NODE_KINDS.filter(kind => kind !== 'start')
      : EDITABLE_NODE_KINDS;
    for (const kind of availableKinds) {
      const btn = grid.createEl('button', {
        cls: 'rp-protocol-editor-node-kind-choice',
        text: t(`protocolEditor.nodeKind.${kind}`),
      });
      btn.setAttr('data-node-kind', kind);
      btn.addEventListener('click', () => {
        if (!this.documentOwner.isCurrent(owner)) return;
        if (isCreating) return;
        setCreating(true);
        this.addNodeAtWorldPoint(kind, x, y, {
          fromNodeId,
          onEditModalOpened: () => closeModal({ restoreFocus: false }),
          onCreateAbandoned: () => closeModal(),
          onCreateFailed: () => setCreating(false),
        });
      });
    }
    const backdropGuard = createModalBackdropCloseGuard(modalEl);
    modalEl.addEventListener('pointerdown', backdropGuard.onPointerDown);
    modalEl.addEventListener('click', (e) => {
      if (isCreating) return;
      if (backdropGuard.shouldCloseOnClick(e)) closeModal();
    });
  }

  private renderDocument(): void {
    if (this.doc === null || this.surfaceEl === null || this.svgEl === null) return;
    this.nodeElementById.clear();
    this.liveNodeGeometryById.clear();
    this.surfaceEl.empty();
    this.svgEl.empty();
    this.highlight = new BranchHighlight(this.nodeElementById);
    const { hidden, counts } = projectBranches(this.doc, this.foldedQuestions);
    this.hiddenNodes = hidden;
    this.scenarioPorts.clear();
    this.cardShifts.clear();
    this.scenario = this.scenarioMode ? scenarioGroups(this.doc) : undefined;
    for (const id of this.foldedQuestions) {
      if (!counts.has(id)) this.foldedQuestions.delete(id);
    }
    this.applyZoom();

    if (this.doc.nodes.length === 0) {
      this.surfaceEl.createDiv({
        cls: 'rp-protocol-editor-empty',
        text: this.plugin.i18n.t('protocolEditor.noNodes'),
      });
      this.renderMinimap();
      return;
    }

    const cards = this.doc.nodes.filter(node => !hidden.has(node.id) && !this.scenario?.owners.has(node.id));
    for (const node of cards) this.renderNode(node, counts.get(node.id) ?? 0);
    if (this.scenario) this.arrangeCards(cards);

    this.renderEdges();
    this.renderMinimap();
  }

  private renderNode(node: ProtocolNodeRecord, count: number): HTMLElement | null {
    if (this.surfaceEl === null) return null;
    const { nodeEl, resizeHandle, outputPort } = renderEditorNode(
      this.surfaceEl, node, this.layoutDirection, this.plugin.i18n.t.bind(this.plugin.i18n), () => this.openEditModal(node),
    );
    this.highlight.bind(node.id, nodeEl);
    if (node.kind === 'question') {
      if (this.scenario) this.mountScenario(nodeEl, node, outputPort);
      mountQuestionActions(nodeEl, this.plugin.i18n.t.bind(this.plugin.i18n), {
        count, folded: this.foldedQuestions.has(node.id),
        toggle: () => this.toggleAnswers(node.id),
        add: this.libraryReadOnly ? undefined : () => {
          if (this.nodeElementById.get(node.id) === nodeEl && !this.isLibraryReadOnly()) {
            this.openEditModal(node, { addAnswer: true });
          }
        },
      });
    }
    this.applyNodePosition(nodeEl, node);
    this.bindNodeControls(node, nodeEl, resizeHandle, outputPort);
    this.nodeElementById.set(node.id, nodeEl);
    return nodeEl;
  }

  private mountScenario(card: HTMLElement, question: ProtocolNodeRecord, output: HTMLElement): void {
    const rows = this.scenario?.groups.get(question.id)?.filter(row => !this.hiddenNodes.has(row.id)) ?? [];
    if (rows.length) this.scenarioPorts.set(question.id, output);
    mountScenarioCard(card, question, rows, {
      t: this.plugin.i18n.t.bind(this.plugin.i18n), direction: this.layoutDirection, readOnly: this.libraryReadOnly,
      edit: (node, trigger) => this.startInlineEdit(card, question.id, node, trigger),
      more: node => this.openEditModal(node),
      connect: (node, row, port) => {
        this.scenarioPorts.set(node.id, port);
        this.nodeElementById.set(node.id, row);
        this.highlight.bind(node.id, row);
        this.bindOutput(node, port);
      },
    });
  }

  private startInlineEdit(card: HTMLElement, questionId: string, node: ProtocolNodeRecord, trigger: HTMLElement): void {
    const owner = this.documentOwner.capture();
    const docId = this.doc?.id;
    if (!owner || this.isLibraryReadOnly() || this.nodeElementById.get(questionId) !== card) return;
    const t = this.plugin.i18n.t.bind(this.plugin.i18n);
    editOnCard(card, node, trigger, {
      t, own: dispose => this.documentOwner.own(owner, dispose),
      save: async values => {
        if (!this.documentOwner.isCurrent(owner) || this.isLibraryReadOnly()) return false;
        try {
          const updated = await this.documentOwner.update(owner, existing => {
            if (!existing) protocolMissingFileError();
            const next = existing.id === docId ? applyInlineEdit(existing, node, values, questionId) : null;
            if (!next) throw new Error(t('protocolEditor.inlineConflict'));
            return { ...next, updatedAt: new Date().toISOString(), viewport: this.currentViewportState() };
          });
          if (!updated || !this.documentOwner.isCurrent(owner)) return false;
          this.doc = updated;
          this.renderDocument();
          this.nodeElementById.get(questionId)?.focus({ preventScroll: true });
          return true;
        } catch (error) {
          if (this.documentOwner.isCurrent(owner)) new Notice(t('protocolEditor.saveFailed', { error: String(error) }));
          return false;
        }
      },
    });
  }

  private arrangeCards(cards: ProtocolNodeRecord[]): void {
    const sizes = new Map<string, Rect>();
    for (const node of cards) {
      const el = this.nodeElementById.get(node.id)!;
      sizes.set(node.id, { x: node.x, y: node.y, width: el.offsetWidth || node.width, height: el.offsetHeight || node.height });
    }
    const positions = reserveCardSpace(cards, sizes);
    for (const node of cards) {
      const rect = positions.get(node.id)!;
      this.cardShifts.set(node.id, rect.y - node.y);
      this.applyNodePosition(this.nodeElementById.get(node.id)!, node);
      this.liveNodeGeometryById.set(node.id, rect);
    }
  }

  private toggleAnswers(id: string): void {
    if (!this.foldedQuestions.delete(id)) this.foldedQuestions.add(id);
    this.renderDocument();
    this.nodeElementById.get(id)?.querySelector<HTMLElement>('.rp-branch-fold')?.focus({ preventScroll: true });
  }

  private applyCreatedProtocolDocument(updated: ProtocolDocumentV1, newNodeId: string): ProtocolNodeRecord | null {
    this.doc = updated;
    this.layoutDirection = protocolEditorLayoutDirectionFromDocument(updated);
    this.viewportEl?.setAttr('data-layout-direction', this.layoutDirection);

    const createdNode = updated.nodes.find(node => node.id === newNodeId) ?? null;
    // Recompute the source card's count and reveal newly connected answers.
    const source = updated.edges.find(edge => edge.toNodeId === newNodeId)?.fromNodeId;
    if (source) this.foldedQuestions.delete(source);
    this.renderDocument();
    return createdNode;
  }

  private scenarioOutput(node: ProtocolNodeRecord): Point | undefined {
    const port = this.scenarioPorts.get(node.id);
    if (!port) return undefined;
    const rect = port.getBoundingClientRect();
    return this.clientPointToWorldPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  private routedDocument(doc: ProtocolDocumentV1): ProtocolDocumentV1 {
    const visible = visibleBranches(doc, this.hiddenNodes);
    if (!this.scenario) return visible;
    return { ...visible, edges: visible.edges.filter(edge => !this.scenario?.owners.has(edge.toNodeId)) };
  }

  private renderEdges(): void {
    if (this.doc === null || this.svgEl === null) return;
    this.highlight.resetEdges();
    if (this.scenario) {
      for (const edge of this.doc.edges) {
        if (this.scenario.owners.has(edge.toNodeId) && !this.hiddenNodes.has(edge.toNodeId)) this.highlight.connect(edge);
      }
    }
    renderEditorEdges(this.svgEl, this.routedDocument(this.doc), this.layoutDirection, this.nodeElementById, {
      output: node => this.scenarioOutput(node),
      editLabel: this.plugin.i18n.t('protocolEditor.editEdge'),
      register: (edge, group) => this.highlight.connect(edge, group),
      edit: edge => this.openEdgeModal(edge),
      remove: id => { void this.deleteEdge(id); },
    });
    this.highlight.paint();
  }

  private updateEdgePaths(): void {
    if (this.doc === null || this.svgEl === null) return;
    updateEditorEdgePaths(this.svgEl, this.routedDocument(this.doc), this.layoutDirection,
      node => this.currentNodeGeometry(node), node => this.scenarioOutput(node));
  }

  private renderMinimap(): void {
    if (!this.doc) return;
    const doc = visibleBranches(this.doc, this.hiddenNodes);
    const overview = this.scenario ? scenarioOverview(doc, this.scenario.owners, this.liveNodeGeometryById) : doc;
    this.minimap?.render(overview, this.viewportEl, this.zoom);
  }

  private updateMinimapViewport(): void {
    this.minimap?.updateViewport(this.viewportEl, this.zoom);
  }

  private panViewportFromMinimapPointer(clientX: number, clientY: number): void {
    if (this.viewportEl === null) return;
    const worldPoint = this.minimap?.worldPointAt(clientX, clientY) ?? null;
    if (worldPoint === null) return;
    const point = worldToSurface(worldPoint);
    this.viewportEl.scrollLeft = point.x * this.zoom - this.viewportEl.clientWidth / 2;
    this.viewportEl.scrollTop = point.y * this.zoom - this.viewportEl.clientHeight / 2;
    this.updateMinimapViewport();
    this.scheduleViewportSave();
  }

  private async deleteEdge(edgeId: string): Promise<void> {
    if (this.protocolPath === null) return;
    if (this.isLibraryReadOnly()) return;
    const owner = this.documentOwner.capture();
    if (owner === null) return;
    try {
      const updated = await this.documentOwner.update(owner, (existing) => {
        if (existing === null) protocolMissingFileError();
        return {
          ...existing,
          edges: removeProtocolEditorEdge(existing.edges, edgeId),
          viewport: this.currentViewportState(),
          updatedAt: new Date().toISOString(),
        };
      });
      if (updated === null || !this.documentOwner.isCurrent(owner)) return;
      new Notice(this.plugin.i18n.t('protocolEditor.edgeDeleted'));
      await this.loadProtocol(owner.path, owner);
    } catch (err) {
      new Notice(this.plugin.i18n.t('protocolEditor.deleteFailed', { error: String(err) }));
    } finally {
      if (this.documentOwner.isCurrent(owner)) this.restoreEditorFocus();
    }
  }

  private applyNodePosition(nodeEl: HTMLElement, node: ProtocolNodeRecord): void {
    const { x, width, height } = node;
    const y = node.y + (this.cardShifts.get(node.id) ?? 0);
    this.liveNodeGeometryById.set(node.id, { x, y, width, height });
    const point = worldToSurface({ x, y });
    const columns = this.layoutDirection === 'TB' && this.scenarioPorts.has(node.id) ? this.scenario?.groups.get(node.id)?.length : 0;
    const displayWidth = columns ? Math.max(width, 124 * columns + 28) : width;
    nodeEl.setAttr('style', `left:${point.x}px;top:${point.y}px;width:${displayWidth}px;min-height:${height}px;${node.color !== undefined ? `--rp-node-color:${node.color};` : ''}`);
  }

  private currentNodeGeometry(node: ProtocolNodeRecord): Rect {
    return this.liveNodeGeometryById.get(node.id) ?? documentNodeRect(node);
  }

  private collectNodeMeasurements(nodes: readonly ProtocolNodeRecord[]): Map<string, Size> {
    const measurements = new Map<string, Size>();
    for (const { id } of nodes) {
      const nodeEl = this.nodeElementById.get(id);
      if (nodeEl === undefined) continue; // Layout falls back to the stored size.
      measurements.set(id, normalizeNodeSize({ width: nodeEl.offsetWidth, height: nodeEl.offsetHeight }));
    }
    return measurements;
  }

  private bindNodeControls(node: ProtocolNodeRecord, nodeEl: HTMLElement, resizeHandle: HTMLElement, outputPort: HTMLElement): void {
    const scope = captureGestures(this.documentOwner);
    if (!scope) return;
    const canEdit = () => !this.libraryReadOnly;
    bindNodeGestures(scope, {
      canEdit,
      zoom: () => this.zoom,
      paint: (preview, rebuildEdges) => {
        this.applyNodePosition(nodeEl, preview);
        if (this.scenario) {
          const rect = this.currentNodeGeometry(preview);
          rect.width = nodeEl.offsetWidth || preview.width;
          rect.height = nodeEl.offsetHeight || preview.height;
        }
        if (rebuildEdges) this.renderEdges();
        else this.updateEdgePaths();
      },
      restoreFocus: () => this.restoreEditorFocus(),
      save: () => { void this.saveNodeGeometry(node); },
    }, node, nodeEl, resizeHandle);
    this.bindOutput(node, outputPort);
  }

  private bindOutput(node: ProtocolNodeRecord, outputPort: HTMLElement): void {
    const scope = captureGestures(this.documentOwner);
    if (!scope) return;
    if (this.svgEl && this.viewportEl) {
      bindConnectionDrag(scope, {
        canEdit: () => !this.libraryReadOnly,
        start: () => worldToSurface(this.scenarioOutput(node) ?? portAnchor(this.currentNodeGeometry(node), outputPortSide(this.layoutDirection))),
        direction: () => this.layoutDirection,
        canvasPoint: event => this.clientPointToCanvasPoint(event.clientX, event.clientY),
        drop: (event, targetId) => {
          if (targetId === null) this.openNodePickerAtPointer(event, node.id);
          else void this.finishConnectionDrag(node.id, targetId);
        },
      }, outputPort, this.viewportEl, this.svgEl);
    }
  }

  private openNodePickerAtPointer(event: MouseEvent, fromNodeId?: string): void {
    const point = this.clientPointToWorldPoint(event.clientX, event.clientY);
    this.openNodeKindPickerAtWorldPoint(point.x - DEFAULT_NODE_WIDTH / 2, point.y - DEFAULT_NODE_HEIGHT / 2, fromNodeId);
  }

  private async finishConnectionDrag(fromNodeId: string, toNodeId: string): Promise<void> {
    if (this.doc === null || this.protocolPath === null || this.isLibraryReadOnly()) return;

    const decision = canCreateProtocolEditorEdge(this.doc.edges, fromNodeId, toNodeId);
    if (decision === 'self') {
      new Notice(this.plugin.i18n.t('protocolEditor.selfEdgeRejected'));
      return;
    }
    if (decision === 'duplicate') {
      new Notice(this.plugin.i18n.t('protocolEditor.duplicateEdgeRejected'));
      return;
    }

    const newEdge = createEditorEdge(edgeUid(), fromNodeId, toNodeId, this.doc.nodes);

    const owner = this.documentOwner.capture();
    if (owner === null) return;
    try {
      const updated = await this.documentOwner.update(owner, (existing) => {
        if (existing === null) protocolMissingFileError();
        const currentDecision = canCreateProtocolEditorEdge(existing.edges, fromNodeId, toNodeId);
        if (currentDecision !== 'ok') return existing;
        const nodes = appendEdgeIdToOptionOrder(existing.nodes, fromNodeId, newEdge.id);
        return { ...existing, nodes, edges: [...existing.edges, newEdge], viewport: this.currentViewportState(), updatedAt: new Date().toISOString() };
      });
      if (updated === null || !this.documentOwner.isCurrent(owner)) return;
      this.foldedQuestions.delete(fromNodeId);
      new Notice(this.plugin.i18n.t('protocolEditor.edgeCreated'));
      await this.loadProtocol(owner.path, owner);
    } catch (err) {
      new Notice(this.plugin.i18n.t('protocolEditor.saveFailed', { error: String(err) }));
    }
  }

  private templateModalHost(): TemplateModalHost | null {
    if (this.doc === null || this.protocolPath === null || this.libraryReadOnly) return null;
    const owner = this.documentOwner.capture();
    if (owner === null) return null;
    const t = this.plugin.i18n.t.bind(this.plugin.i18n);
    return {
      t,
      doc: this.doc,
      own: dispose => this.documentOwner.own(owner, dispose),
      save: async fields => {
        if (!this.documentOwner.isCurrent(owner) || this.isLibraryReadOnly()) return false;
        try {
          const updated = await this.documentOwner.update(owner, existing => {
            if (existing === null) protocolMissingFileError();
            return { ...existing, ...fields, updatedAt: new Date().toISOString() };
          });
          if (updated === null || !this.documentOwner.isCurrent(owner) || this.doc === null) return false;
          this.doc = { ...this.doc, ...fields };
          return true;
        } catch (error) {
          if (this.documentOwner.isCurrent(owner)) new Notice(t('protocolEditor.saveFailed', { error: String(error) }));
          return false;
        }
      },
    };
  }

  private openSelfCheckModal(): void {
    const host = this.templateModalHost();
    if (host) openSelfCheckModal(host);
  }

  private openConclusionDraftModal(): void {
    const host = this.templateModalHost();
    if (host) openConclusionDraftModal(host);
  }


  /* Phase 4D — persist node position/size change */
  private async saveNodeGeometry(node: ProtocolNodeRecord): Promise<void> {
    if (this.protocolPath === null) return;
    if (this.isLibraryReadOnly()) return;

    const geometry = {
      id: node.id,
      x: Math.round(node.x),
      y: Math.round(node.y),
      width: Math.round(node.width),
      height: Math.round(node.height),
    };
    const viewport = this.currentViewportState();

    const owner = this.documentOwner.capture();
    if (owner === null) return;
    try {
      const updated = await this.documentOwner.update(owner, (existing) => {
        if (existing === null) protocolMissingFileError();
        const nodes = existing.nodes.map((n) =>
          n.id === geometry.id
            ? { ...n, x: geometry.x, y: geometry.y, width: geometry.width, height: geometry.height }
            : n,
        );
        return { ...existing, nodes, viewport, updatedAt: new Date().toISOString() };
      });
      if (updated === null || !this.documentOwner.isCurrent(owner)) return;

      this.doc = updated;
      if (this.scenario && !this.surfaceEl?.querySelector('.rp-scenario-edit')) {
        this.renderDocument();
        return;
      }
      const nodeEl = this.nodeElementById.get(geometry.id);
      const updatedNode = updated.nodes.find((n) => n.id === geometry.id);
      if (nodeEl !== undefined && updatedNode !== undefined) {
        this.applyNodePosition(nodeEl, updatedNode);
      }
      this.updateEdgePaths();
      this.renderMinimap();
    } catch (err) {
      new Notice(this.plugin.i18n.t('protocolEditor.saveFailed', { error: String(err) }));
    }
  }

  private bindViewportControls(): void {
    const scope = captureGestures(this.documentOwner);
    if (!scope || !this.viewportEl) return;
    bindViewportControls(scope, this.viewportEl, {
      zoom: () => this.zoom,
      setZoom: zoom => {
        this.zoom = zoom;
        this.applyZoom();
      },
      createAt: event => {
        if (!this.surfaceEl?.querySelector('.rp-scenario-edit')) this.openNodePickerAtPointer(event);
      },
      updateMinimap: () => this.updateMinimapViewport(),
      scheduleSave: () => this.scheduleViewportSave(),
      finishPan: () => {
        this.restoreEditorFocus();
        void this.persistViewportState();
      },
    });
  }

  private autoLayoutNodes(direction: LayoutDirection): void {
    if (this.doc === null || this.protocolPath === null) return;
    if (this.isLibraryReadOnly()) return;
    const { nodes, edges } = this.doc;
    if (nodes.length === 0) return;
    // Inline rows are not standalone card measurements in the stored layout.
    const layout = layoutProtocolNodes(nodes, edges, this.scenario ? new Map() : this.collectNodeMeasurements(nodes), direction);

    this.layoutDirection = direction;
    const owner = this.documentOwner.capture();
    if (owner === null) return;
    void this.documentOwner.update(owner, (existing) => {
      if (existing === null) protocolMissingFileError();
      const updatedNodes = existing.nodes.map((n) => {
        const position = layout.get(n.id);
        return position === undefined ? n : { ...n, ...position };
      });
      return {
        ...existing,
        layoutDirection: direction,
        nodes: updatedNodes,
        viewport: this.currentViewportState(),
        updatedAt: new Date().toISOString(),
      };
    }).then(async (updated) => {
      if (updated === null || !this.documentOwner.isCurrent(owner)) return;
      new Notice(this.plugin.i18n.t('protocolEditor.autoLayoutDone'));
      await this.loadProtocol(owner.path, owner);
    }).catch((err) => {
      new Notice(this.plugin.i18n.t('protocolEditor.saveFailed', { error: String(err) }));
    });
  }

  private bindMinimapControls(): void {
    const scope = captureGestures(this.documentOwner);
    const element = this.minimap?.element;
    if (!scope || !element) return;

    element.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        this.minimap?.toggle();
      }
    });

    element.addEventListener('mousedown', (e: MouseEvent) => {
      if (!scope.isCurrent()) return;
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      this.minimap?.element.addClass('is-dragging');
      this.panViewportFromMinimapPointer(e.clientX, e.clientY);

      const onMove = (ev: MouseEvent) => {
        ev.preventDefault();
        this.panViewportFromMinimapPointer(ev.clientX, ev.clientY);
      };
      const onUp = () => {
        this.minimap?.element.removeClass('is-dragging');
        void this.persistViewportState();
      };
      scope.track(onMove, onUp, () => element.removeClass('is-dragging'));
    });
  }

  private applyZoom(): void {
    const scaledWidth = `${DEFAULT_VIEWPORT_WIDTH * this.zoom}px`;
    const scaledHeight = `${DEFAULT_VIEWPORT_HEIGHT * this.zoom}px`;
    if (this.viewportEl !== null) {
      this.viewportEl.setAttr('data-zoom', String(this.zoom));
      this.viewportEl.setAttr('data-layout-direction', this.layoutDirection);
      this.viewportEl.style.setProperty('--rp-protocol-editor-zoom', String(this.zoom));
      this.minimap?.setZoom(this.zoom);
    }
    if (this.surfaceEl !== null) {
      this.surfaceEl.setAttr('style', `width:${DEFAULT_VIEWPORT_WIDTH}px;height:${DEFAULT_VIEWPORT_HEIGHT}px;transform:scale(${this.zoom});`);
    }
    if (this.svgEl !== null) {
      this.svgEl.setAttr('viewBox', `0 0 ${DEFAULT_VIEWPORT_WIDTH} ${DEFAULT_VIEWPORT_HEIGHT}`);
      this.svgEl.setAttr('style', `width:${DEFAULT_VIEWPORT_WIDTH}px;height:${DEFAULT_VIEWPORT_HEIGHT}px;transform:scale(${this.zoom});`);
    }
    if (this.viewportEl !== null) {
      this.viewportEl.style.setProperty('--rp-protocol-editor-scaled-width', scaledWidth);
      this.viewportEl.style.setProperty('--rp-protocol-editor-scaled-height', scaledHeight);
    }
  }

  private clientPointToCanvasPoint(clientX: number, clientY: number): Point {
    if (this.viewportEl === null) return { x: 0, y: 0 };
    const rect = this.viewportEl.getBoundingClientRect();
    return {
      x: (this.viewportEl.scrollLeft + clientX - rect.left) / this.zoom,
      y: (this.viewportEl.scrollTop + clientY - rect.top) / this.zoom,
    };
  }

  private clientPointToWorldPoint(clientX: number, clientY: number): Point {
    return surfaceToWorld(this.clientPointToCanvasPoint(clientX, clientY));
  }

  private restoreEditorFocus(): void {
    const owner = this.documentOwner.capture();
    if (owner === null) return;
    window.requestAnimationFrame(() => {
      if (!this.documentOwner.isCurrent(owner)) return;
      if (this.viewportEl === null || !this.viewportEl.isConnected) return;
      if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.rp-protocol-editor-modal') !== null) return;
      this.viewportEl.setAttr('tabindex', '-1');
      this.viewportEl.focus({ preventScroll: true });
    });
  }

  private restoreViewportState(): void {
    if (this.viewportEl === null || this.doc === null) return;
    const owner = this.documentOwner.capture();
    if (owner === null) return;
    const viewport = this.doc.viewport ?? { x: 0, y: 0, zoom: this.zoom };
    window.requestAnimationFrame(() => {
      if (!this.documentOwner.isCurrent(owner) || this.viewportEl === null) return;
      this.viewportEl.scrollLeft = Math.max(0, viewport.x + PROTOCOL_EDITOR_ORIGIN_X * this.zoom);
      this.viewportEl.scrollTop = Math.max(0, viewport.y + PROTOCOL_EDITOR_ORIGIN_Y * this.zoom);
      this.updateMinimapViewport();
    });
  }

  private currentViewportState(): { x: number; y: number; zoom: number } {
    if (this.viewportEl === null) {
      return { x: this.doc?.viewport?.x ?? 0, y: this.doc?.viewport?.y ?? 0, zoom: this.zoom };
    }
    return {
      x: Math.round(this.viewportEl.scrollLeft - PROTOCOL_EDITOR_ORIGIN_X * this.zoom),
      y: Math.round(this.viewportEl.scrollTop - PROTOCOL_EDITOR_ORIGIN_Y * this.zoom),
      zoom: this.zoom,
    };
  }

  private scheduleViewportSave(): void {
    if (this.protocolPath === null || this.doc === null) return;
    this.clearPendingViewportSave();
    this.viewportSaveTimer = window.setTimeout(() => {
      void this.persistViewportState();
    }, 400);
  }

  private clearPendingViewportSave(): void {
    if (this.viewportSaveTimer !== null) {
      window.clearTimeout(this.viewportSaveTimer);
      this.viewportSaveTimer = null;
    }
  }

  private async persistViewportState(): Promise<void> {
    if (this.protocolPath === null || this.doc === null) return;
    if (this.isLibraryReadOnly()) return;
    this.clearPendingViewportSave();
    const viewport = this.currentViewportState();
    const owner = this.documentOwner.capture();
    if (owner === null) return;
    try {
      const updated = await this.documentOwner.update(owner, (existing) => {
        if (existing === null) protocolMissingFileError();
        return { ...existing, viewport, updatedAt: new Date().toISOString() };
      });
      if (updated === null || !this.documentOwner.isCurrent(owner)) return;
      this.doc = { ...this.doc, viewport };
    } catch (err) {
      new Notice(this.plugin.i18n.t('protocolEditor.saveFailed', { error: String(err) }));
    }
  }

  private openEdgeModal(edge: ProtocolEdgeRecord): void {
    if (this.protocolPath === null || this.doc === null) return;
    const owner = this.documentOwner.capture();
    if (owner === null) return;
    const t = this.plugin.i18n.t.bind(this.plugin.i18n);
    const isCurrent = () => this.documentOwner.isCurrent(owner);
    openEdgeEditModal({
      t,
      nodes: this.doc.nodes,
      nodeTitle: node => nodeTitle(node, t),
      edges: () => this.doc?.edges ?? [],
      isCurrent,
      own: dispose => this.documentOwner.own(owner, () => {
        dispose();
        if (isCurrent()) this.restoreEditorFocus();
      }),
      save: async edit => {
        if (this.isLibraryReadOnly()) return false;
        const updated = await this.documentOwner.update(owner, existing => {
          if (existing === null) protocolMissingFileError();
          return {
            ...applyEdgeEdit(existing, edit),
            viewport: this.currentViewportState(),
            updatedAt: new Date().toISOString(),
          };
        });
        if (updated === null || !isCurrent()) return false;
        this.doc = updated;
        return true;
      },
      reload: () => { void this.loadProtocol(owner.path, owner); },
      deleteEdge: () => this.deleteEdge(edge.id),
    }, edge);
  }

  /* Phase 4D — open edit modal for a node */
  private openEditModal(node: ProtocolNodeRecord, options?: NodeEditOptions): void {
    if (this.protocolPath === null) return;
    const owner = this.documentOwner.capture();
    if (owner === null) return;
    const restoreNodeFocus = () => {
      window.requestAnimationFrame(() => {
        if (!this.documentOwner.isCurrent(owner)) return;
        const active = document.activeElement as HTMLElement | null;
        // A new dialog, another editor, or a user-selected control wins.
        if (active?.isConnected && active !== document.body && active !== this.viewportEl) return;
        const target = Array.from(this.surfaceEl?.querySelectorAll<HTMLElement>('.rp-protocol-editor-node') ?? [])
          .find(element => element.getAttribute('data-node-id') === node.id && element.isConnected);
        const row = this.nodeElementById.get(node.id)?.querySelector<HTMLElement>('.rp-scenario-caption');
        if (row && this.scenario?.owners.has(node.id)) row.focus({ preventScroll: true });
        else if (target !== undefined) target.focus({ preventScroll: true });
        else if (this.viewportEl?.isConnected) {
          this.viewportEl.setAttr('tabindex', '-1');
          this.viewportEl.focus({ preventScroll: true });
        }
      });
    };
    openNodeEditModal({
      t: this.plugin.i18n.t.bind(this.plugin.i18n),
      doc: this.doc,
      snippetOptions: () => ({
        app: this.app,
        snippetService: this.plugin.snippetService,
        rootPath: this.plugin.settings.snippetFolderPath,
      }),
      isCurrent: () => this.documentOwner.isCurrent(owner),
      isReadOnly: () => this.isLibraryReadOnly(),
      own: dispose => this.documentOwner.own(owner, dispose),
      commit: edit => this.documentOwner.update(owner, existing => {
        if (existing === null) protocolMissingFileError();
        return {
          ...applyNodeEdit(existing, edit),
          viewport: this.currentViewportState(),
          updatedAt: new Date().toISOString(),
        };
      }),
      accept: (updated, addedAnswers) => {
        if (addedAnswers) this.foldedQuestions.delete(node.id);
        this.doc = updated;
      },
      renderDocument: () => this.renderDocument(),
      reload: () => this.loadProtocol(owner.path, owner),
      restoreNodeFocus,
    }, node, options);
  }
}
