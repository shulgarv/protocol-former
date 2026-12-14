import { TFile, TFolder, setIcon, type App, type Editor, type EventRef } from 'obsidian';
import { GraphValidator } from '../graph/graph-validator';
import type { AnswerNode, ParseResult, ProtocolGraph, QuestionNode, RPEdge } from '../graph/graph-model';
import { isLibraryManagedPath } from '../library/library-paths';
import { isProtocolDocumentV1 } from '../protocol/protocol-document';
import { readConclusionBlocks, type ConclusionBlock } from '../protocol/conclusion-blocks';
import type { IntegratedRunnerSurface } from './integrated-runner-surface';
import type { Translator } from '../i18n';
import type { ProtocolDocumentParser } from '../protocol/protocol-document-parser';
import type { ProtocolDocumentStore } from '../protocol/protocol-document-store';
import { AnswerDrafts, isBlankAnswer } from '../runner/answer-text';
import { actionAvailable, resolveRunnerKey, type RunnerKeyAction, type RunnerKeyContext } from '../runner/keymap';
import type { RunnerShortcut, ShortcutOverrides } from '../runner/shortcuts';
import { RunnerSnippetModal } from './runner-snippet-modal';
import type { RunnerOptionTarget } from '../runner/option-target';
import { ProtocolRunner } from '../runner/protocol-runner';
import { RunnerOutput, type AccumulatorDelta } from '../runner/runner-output';
import { RunnerProgress } from '../runner/runner-progress';
import { renderCompleteHeading } from '../runner/render/render-complete';
import { renderErrorList } from '../runner/render/render-error';
import { renderRunnerFooter } from '../runner/render/render-footer';
import { applyOptionBadges, createKeyHints } from '../runner/render/render-key-hints';
import { renderLoopPicker } from '../runner/render/render-loop-picker';
import type { OptionHost } from '../runner/render/render-options';
import { createProgressBar } from '../runner/render/render-progress';
import { renderQuestionAtNode } from '../runner/render/render-question';
import {
  renderSnippetFillLoading,
  renderSnippetFillNotFound,
  renderSnippetFillUnsupportedFormat,
} from '../runner/render/render-snippet-fill';
import { renderSnippetPicker } from '../runner/render/render-snippet-picker';
import { renderWriteStatus, type WriteStatus } from '../runner/render/render-write-status';
import type { RunnerState } from '../runner/runner-state';
import { snippetForInsertion, type MdTemplateSnippet } from '../snippets/snippet-model';
import type { SnippetResolution, SnippetService } from '../snippets/snippet-service';
import { CSS_CLASS } from '../constants/css-classes';
import { SnippetFillInModal } from './snippet-fill-in-modal';
import { SnippetTreePicker } from './snippet-tree-picker';
import { ConfirmModal } from './confirm-modal';
import { RunnerConclusionDraft } from './runner-conclusion-draft';
import { RunnerDraftTarget } from './runner-draft-target';
import { applyQuestionEdit, questionEditRevision } from './protocol-editor/question-edit';
import { RunnerQuestionModal } from './runner-question-modal';

/** Only explicitly localized failures may be shown in the question editor. */
class QuestionEditFailure extends Error {}

/** `document` is absent in the node test environment; the host must not assume it. */
function currentActiveElement(): Element | null {
  return typeof document === 'undefined' ? null : document.activeElement;
}

function protocolDisplayName(path: string): string {
  const base = path.split('/').pop() ?? path;
  return base
    .replace(/\.rp\.json$/i, '')
    .replace(/\.json$/i, '')
    .replace(/\.canvas$/i, '');
}

interface RenderRequests {
  focusRequest?: string;
  /** One render only: history restores a path, never a cached template. */
  pickedTemplate?: MdTemplateSnippet;
}

export interface RunnerSessionHostOptions {
  app: App;
  protocolPath: string;
  targetNote: TFile;
  startNodeId?: string;
  protocolDocumentStore: Pick<ProtocolDocumentStore, 'read'> & Partial<Pick<ProtocolDocumentStore, 'update'>>;
  getProtocolFolderPath?(): string;
  onProtocolEdited?(path: string): void;
  protocolDocumentParser: Pick<ProtocolDocumentParser, 'parse'>;
  snippetService: SnippetService;
  getTextSeparator(): 'newline' | 'space';
  getSnippetFolderPath(): string;
  isRunnerDraftEnabled?(): boolean;
  getRunnerDraftScale?(): number | undefined;
  /** Floating shells take focus on open; the sidebar leaf already owns it. */
  autoFocusOnMount?: boolean;
  /** Optional editor projection; all session state and writes stay in this host. */
  integrated?: {
    surface: Pick<IntegratedRunnerSurface, 'beginManual' | 'finishManual' | 'answering' | 'available' | 'afterRender'>;
    draftParent: HTMLElement;
    revealDraft(focus: () => void): Promise<void>;
  };
  /** Initial hint-row visibility for this session. Absent = visible. */
  keyHintsVisibleByDefault?: boolean;
  getShortcuts?(): ShortcutOverrides | undefined;
  withTargetNoteLock(path: string, operation: () => Promise<void>): Promise<void>;
  t: Translator;
  notify(message: string): void;
  onRequestClose(): void;
}

/**
 * Presentation-neutral owner of one transient protocol execution session.
 * Construction is inert; mount() creates DOM and starts asynchronous bootstrap.
 */
export class RunnerSessionHost {
  private readonly options: RunnerSessionHostOptions;
  private readonly runner: ProtocolRunner;
  private output: RunnerOutput | null = null;
  private deferredOpening: AccumulatorDelta | null = null;

  private mounted = false;
  /** Mount/dispose ownership: bootstrap and accepted note writes. */
  private lifecycleGeneration = 0;
  /** Render/dispose ownership: picker/resolution/fill UI, errors, and timers. */
  private operationGeneration = 0;
  private graph: ProtocolGraph | null = null;
  private protocolFile: TFile | null = null;
  private editRevision: string | null = null;
  private questionModal: RunnerQuestionModal | null = null;
  private selfCheckItems: string[] = [];
  private selfCheckEnabled = false;
  private conclusionBlocks: ConclusionBlock[] = [];

  private rootEl: HTMLElement | null = null;
  private headerEl: HTMLElement | null = null;
  private progress: RunnerProgress | null = null;
  private renderProgress: ((percent: number) => void) | null = null;
  private contentEl: HTMLElement | null = null;
  private actionsEl: HTMLElement | null = null;
  private footerBtnRowEl: HTMLElement | null = null;
  /** Options rendered by the current state, in numeric-dispatch order. */
  private renderedOptions: RunnerOptionTarget[] = [];
  /** Session-scoped hint-row visibility (H); seeded from settings when the session opens. */
  private hintsVisible = true;
  private renderHints: ReturnType<typeof createKeyHints> | null = null;
  /** Requests root focus after the next render (open, keyboard action, click). */
  private focusAfterRender = false;
  /** Focus was inside the runner when the render started (click path restore). */
  private focusWasInsideBeforeRender = false;

  private targetDeleteEventRef: EventRef | null = null;
  private snippetTreePicker: SnippetTreePicker | null = null;
  private snippetModal: RunnerSnippetModal | null = null;
  private fillModal: SnippetFillInModal | null = null;
  private completionTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private readonly answerDrafts = new AnswerDrafts();
  private readonly initiallyFocusedAnswers = new Set<string>();
  private pendingAnswerFocus: { answerId: string; textarea: HTMLTextAreaElement; explicit: boolean } | null = null;
  private readonly textareaResizes = new Map<HTMLTextAreaElement, () => void>();
  private answerFieldsTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  private conclusionDraft: RunnerConclusionDraft | null = null;
  private draftTarget: RunnerDraftTarget | null = null;
  private draftEditorEventRef: EventRef | null = null;
  private draftWriting = false;
  private draftInsertionAttempt: { editor: Editor; text: string; content: string | null; applied: boolean } | null = null;
  private closeConfirmation: ConfirmModal | null = null;
  private readonly checkedSelfCheckItems = new Set<number>();

  constructor(options: RunnerSessionHostOptions) {
    this.options = options;
    this.hintsVisible = !options.integrated && options.keyHintsVisibleByDefault !== false;
    this.runner = new ProtocolRunner({
      defaultSeparator: options.getTextSeparator(),
      t: options.t,
    });
  }

  isMounted(): boolean {
    return this.mounted;
  }

  hasOpenChildModal(): boolean {
    return this.snippetModal !== null || this.fillModal !== null || this.closeConfirmation !== null || this.questionModal !== null;
  }

  hasUninsertedDraft(): boolean {
    return this.conclusionDraft?.hasUninsertedText() === true;
  }

  updateDraftScale(value: number): void {
    this.conclusionDraft?.updateScale(value);
  }

  /** Shared guard for cancellable shell gestures; dispose is a forced boundary. */
  hasCloseProtection(): boolean {
    return this.questionModal !== null || this.output?.isBlocked() === true || this.draftWriting
      || this.draftInsertionAttempt !== null || this.answerDrafts.hasUnsubmitted()
      || this.hasUninsertedDraft();
  }

  /** User-requested closes are cancellable. Disposal/unload remains unconditional. */
  requestClose(): void {
    if (!this.mounted || this.closeConfirmation !== null || this.questionModal !== null) return;
    if (this.draftWriting || this.output?.isWriting()) {
      this.options.notify(this.options.t('protocolRunner.processing'));
      return;
    }
    if (!this.hasCloseProtection()) {
      this.options.onRequestClose();
      return;
    }
    const t = this.options.t;
    const confirmation = new ConfirmModal(this.options.app, {
      title: t('runnerDraft.closeTitle'),
      body: t('runnerDraft.closeMessage'),
      confirmLabel: t('runnerDraft.discard'),
      cancelLabel: t('runnerDraft.cancel'),
      destructive: true,
    });
    this.closeConfirmation = confirmation;
    const generation = this.lifecycleGeneration;
    confirmation.open();
    void confirmation.result.then((result) => {
      if (this.closeConfirmation !== confirmation) return;
      this.closeConfirmation = null;
      if (result === 'confirm' && this.isLifecycleCurrent(generation)) {
        if (this.draftWriting || this.output?.isWriting()) this.requestClose();
        else this.options.onRequestClose();
      }
    });
  }

  getHeaderElement(): HTMLElement | null {
    return this.headerEl;
  }

  async mount(rootEl: HTMLElement): Promise<boolean> {
    if (this.mounted) return false;

    this.mounted = true;
    const lifecycleGeneration = ++this.lifecycleGeneration;
    const outputTarget = new RunnerDraftTarget(this.options.app, this.options.targetNote);
    this.draftTarget = outputTarget;
    outputTarget.resolve();
    this.draftEditorEventRef = this.options.app.workspace.on('active-leaf-change', () => {
      outputTarget.resolve();
    });
    let appliedEditor: Editor | null = null;
    let appliedContent: string | null = null;
    const requireBoundFile = () => {
      if (this.options.app.vault.getAbstractFileByPath(this.options.targetNote.path) !== this.options.targetNote) {
        throw new Error('Bound note is no longer available');
      }
    };
    this.output = new RunnerOutput({
      withLock: (operation) => this.options.withTargetNoteLock(this.options.targetNote.path, operation),
      read: () => {
        requireBoundFile();
        // Fallback recovery must verify persisted bytes, not another unsaved
        // editor buffer. Live-editor recovery above requires a confirmed save.
        return this.options.app.vault.read(this.options.targetNote);
      },
      process: async transform => {
        requireBoundFile();
        const target = outputTarget.resolve();
        if (target === null) {
          await this.options.app.vault.process(this.options.targetNote, current => {
            requireBoundFile();
            return transform(current);
          });
          return;
        }
        const current = target.editor.getValue();
        const next = transform(current);
        target.editor.replaceRange(next.slice(current.length), target.editor.offsetToPos(current.length));
        appliedEditor = target.editor;
        appliedContent = target.editor.getValue();
        await target.save();
        appliedEditor = null;
        appliedContent = null;
      },
      recoverApplied: async () => {
        requireBoundFile();
        const target = outputTarget.resolve();
        // Runtime limitation: even unrelated edits make a rejected save
        // uncertain. Only the exact post-insertion snapshot can be retried;
        // editor identity alone cannot prove the output survived undo/deletion.
        if (target === null || target.editor !== appliedEditor
          || target.editor.getValue() !== appliedContent) return false;
        await target.save();
        appliedEditor = null;
        appliedContent = null;
        return true;
      },
      isCurrent: () => this.isLifecycleCurrent(lifecycleGeneration),
    });
    this.rootEl = rootEl;
    this.buildDom(rootEl);
    // The floating shell is opened by an explicit command, so taking focus is
    // expected; the sidebar leaf already owns focus and opts out.
    this.focusAfterRender = this.options.autoFocusOnMount !== false;
    this.targetDeleteEventRef = this.options.app.vault.on('delete', (deletedFile) => {
      if (
        !this.mounted
        || !(deletedFile instanceof TFile)
        || deletedFile.path !== this.options.targetNote.path
      ) return;

      // Invalidate every owned continuation before requesting shell close.
      this.dispose();
      this.options.onRequestClose();
    });

    const protocolFile = this.options.app.vault.getAbstractFileByPath(this.options.protocolPath);
    if (!(protocolFile instanceof TFile)) {
      this.failBootstrap(this.options.t('inlineRunner.protocolFileNotFound', {
        path: this.options.protocolPath,
      }), lifecycleGeneration);
      return false;
    }

    let content: string;
    try {
      const canonicalDocument = await this.options.protocolDocumentStore.read(this.options.protocolPath);
      if (!this.isLifecycleCurrent(lifecycleGeneration)) return false;
      if (canonicalDocument === null) {
        this.failBootstrap(this.options.t('inlineRunner.couldNotReadProtocol', {
          path: this.options.protocolPath,
        }), lifecycleGeneration);
        return false;
      }

      content = await this.options.app.vault.read(protocolFile);
      if (!this.isLifecycleCurrent(lifecycleGeneration)) return false;
    } catch {
      this.failBootstrap(this.options.t('inlineRunner.couldNotReadProtocol', {
        path: this.options.protocolPath,
      }), lifecycleGeneration);
      return false;
    }

    this.protocolFile = protocolFile;
    this.readRunnerConfiguration(content);
    const parseResult = this.parseGraph(content);
    if (!parseResult.success) {
      this.failBootstrap(parseResult.error, lifecycleGeneration);
      return false;
    }

    if (!this.isLifecycleCurrent(lifecycleGeneration)) return false;

    this.graph = parseResult.graph;
    this.progress = new RunnerProgress(this.graph, this.options.startNodeId);
    // The draft panel is built in mount() before the protocol file is read, so
    // seed the protocol's preconfigured items once the document is validated.
    this.conclusionDraft?.setPresetBlocks(this.conclusionBlocks);
    this.runner.start(this.graph, this.options.startNodeId);
    // Startup can emit text before a user action. Keep it separate from
    // accepted output until the first advance, except for explicit starts and
    // protocols with no interaction left to trigger a write.
    this.deferredOpening = this.captureAccumulatorDelta('');
    if (this.deferredOpening !== null
      && (this.options.startNodeId !== undefined || this.runner.getState().status === 'complete')) {
      await this.appendToTargetNote(null, lifecycleGeneration);
    } else {
      this.render();
    }
    return this.mounted;
  }

  /** Forced teardown (unload, note deletion, host detach); never opens a dialog. */
  dispose(): void {
    if (!this.mounted && this.rootEl === null) return;

    this.mounted = false;
    ++this.lifecycleGeneration;
    ++this.operationGeneration;
    this.clearCompletionTimer();
    this.clearPendingAnswerFields();
    this.disposeSnippetPicker();
    this.closeFillModal();
    this.questionModal?.dispose();
    this.questionModal = null;
    this.protocolFile = null;
    this.editRevision = null;
    this.closeConfirmation?.close();
    this.closeConfirmation = null;
    this.conclusionDraft?.destroy();
    this.conclusionDraft = null;
    this.draftTarget?.clear();
    this.draftTarget = null;
    this.draftInsertionAttempt = null;
    this.deferredOpening = null;
    if (this.draftEditorEventRef !== null) {
      this.options.app.workspace.offref(this.draftEditorEventRef);
      this.draftEditorEventRef = null;
    }
    this.checkedSelfCheckItems.clear();
    if (this.targetDeleteEventRef !== null) {
      this.options.app.vault.offref(this.targetDeleteEventRef);
      this.targetDeleteEventRef = null;
    }

    if (this.rootEl !== null) {
      this.rootEl.removeClass('rp-runner-session-root');
      this.rootEl.removeClass('rp-state-actions');
      this.rootEl.removeClass('rp-state-content-only');
      this.rootEl.empty();
    }
    this.rootEl = null;
    this.headerEl = null;
    this.progress = null;
    this.renderProgress = null;
    this.contentEl = null;
    this.actionsEl = null;
    this.footerBtnRowEl = null;
    this.renderHints = null;
    this.renderedOptions = [];
    this.graph = null;
    this.selfCheckItems = [];
    this.selfCheckEnabled = false;
    this.conclusionBlocks = [];
    this.answerDrafts.clear();
    this.initiallyFocusedAnswers.clear();
  }

  checkCommand(kind: RunnerShortcut, checking: boolean): boolean {
    if (!this.mounted || !this.graph || this.hasOpenChildModal() || !actionAvailable(kind, this.buildKeyContext())) return false;
    if (this.options.integrated?.surface.answering && kind !== 'focus-free-text' && kind !== 'close') return false;
    if (checking) return true;
    if (kind === 'skip' || kind === 'edit' || (kind === 'focus-free-text' && !this.options.integrated?.surface.answering)) {
      this.rootEl?.focus({ preventScroll: true });
    }
    return this.handleKeyAction({ kind });
  }

  handleKeydown(event: KeyboardEvent): boolean {
    if (!this.mounted || this.questionModal !== null || this.snippetModal !== null || event.defaultPrevented) return false;
    const action = resolveRunnerKey({
      code: event.code,
      key: event.key,
      ctrlKey: event.ctrlKey,
      metaKey: event.metaKey,
      altKey: event.altKey,
      shiftKey: event.shiftKey,
      isComposing: event.isComposing,
      keyCode: event.keyCode,
      target: event.target as HTMLElement | null,
    }, this.buildKeyContext(), this.options.getShortcuts?.());
    if (action === null) return false;
    const handled = this.handleKeyAction(action, event.target);
    if (handled) event.preventDefault();
    return handled;
  }

  /** Availability snapshot for the keymap and the hint row. */
  private buildKeyContext(): RunnerKeyContext {
    const write = this.getWriteStatus();
    if (write !== null) return { mode: write.kind === 'writing' ? 'writing' : 'recovery' };

    const state = this.runner.getState();
    const draft = this.conclusionDraft;
    const hasConclusionDraft = draft !== null && this.options.isRunnerDraftEnabled?.() !== false;
    return {
      mode: 'ready',
      optionCount: this.renderedOptions.length,
      canStepBack: 'canStepBack' in state ? state.canStepBack : Boolean(this.options.integrated && state.status === 'complete'),
      canRedo: 'canRedo' in state ? state.canRedo : false,
      canSkip: this.canSkipCurrentQuestion(state),
      canEdit: !!this.editableQuestion(state),
      hasFreeTextOption: Boolean(this.options.integrated && this.canSkipCurrentQuestion(state))
        || this.renderedOptions.some((option) => option.keyboardElement !== undefined),
      hasConclusionDraft,
      canInsertConclusion: hasConclusionDraft && !this.options.integrated?.surface.answering
        && state.status !== 'awaiting-snippet-fill' && draft.hasUninsertedText(),
    };
  }

  private canSkipCurrentQuestion(state: RunnerState): boolean {
    if (state.status !== 'at-node' || this.graph === null) return false;
    if (this.graph.nodes.get(state.currentNodeId)?.kind !== 'question') return false;
    const hasAnswers = (this.graph.adjacency.get(state.currentNodeId) ?? [])
      .some((nodeId) => this.graph?.nodes.get(nodeId)?.kind === 'answer');
    return hasAnswers && typeof this.runner.skip === 'function';
  }

  private handleKeyAction(action: RunnerKeyAction, target?: EventTarget | null): boolean {
    switch (action.kind) {
      case 'choose-option': {
        const option = this.renderedOptions[action.index - 1];
        if (option === undefined) return false;
        this.focusAfterRender = true;
        option.activate();
        return true;
      }
      case 'back':
      case 'redo':
        this.focusAfterRender = true;
        this.navigateHistory(action.kind);
        return true;
      case 'edit': {
        const question = this.editableQuestion(this.runner.getState());
        if (!question) return false;
        this.openQuestionEditor(question);
        return true;
      }
      case 'skip':
        this.focusAfterRender = true;
        void this.handleSkipClick();
        return true;
      case 'focus-free-text':
        if (this.options.integrated && this.canSkipCurrentQuestion(this.runner.getState())) {
          void this.manualAnswer();
          return true;
        }
        return this.focusFreeTextOption();
      case 'submit-free-text': {
        // Ctrl+Space confirms the free-text field the caret is in. The target
        // check keeps the chord inert anywhere else (root, conclusion draft,
        // option buttons), so no other control loses its native Space.
        const option = this.renderedOptions.find(
          (candidate) => candidate.keyboardElement === target,
        );
        if (option?.submit === undefined) return false;
        option.submit();
        return true;
      }
      case 'focus-conclusion': {
        if (this.conclusionDraft === null) return false;
        if (this.options.integrated) {
          const draft = this.conclusionDraft;
          void this.options.integrated.revealDraft(() => {
            if (this.mounted && draft === this.conclusionDraft) draft.focusInput();
          });
        } else this.conclusionDraft.focusInput();
        return true;
      }
      case 'insert-conclusion':
        if (this.conclusionDraft === null) return false;
        void this.insertConclusionDraft();
        return true;
      case 'toggle-hints':
        this.hintsVisible = !this.hintsVisible;
        this.renderShortcuts();
        return true;
      case 'close':
        this.requestClose();
        return true;
      default: {
        const exhaustive: never = action;
        return exhaustive;
      }
    }
  }

  private navigateHistory(direction: 'back' | 'redo'): void {
    if (direction === 'back') this.runner.stepBack();
    else this.runner.redo();
    this.progress?.resetWatermark();
    this.render();
  }

  private focusFreeTextOption(): boolean {
    const freeTextOptions = this.renderedOptions.filter(
      (option): option is RunnerOptionTarget & { keyboardElement: HTMLElement } =>
        option.keyboardElement !== undefined,
    );
    if (freeTextOptions.length === 0) return false;
    const blank = freeTextOptions.find((option) =>
      isBlankAnswer((option.keyboardElement as HTMLTextAreaElement).value));
    const target = blank ?? freeTextOptions[0];
    if (target === undefined) return false;
    target.keyboardElement.focus();
    return true;
  }

  private isLifecycleCurrent(generation: number): boolean {
    return this.mounted && generation === this.lifecycleGeneration;
  }

  /** Recovery controls belong to one render but must work while normal operations are blocked. */
  private isRenderCurrent(lifecycleGeneration: number, operationGeneration: number): boolean {
    return this.isLifecycleCurrent(lifecycleGeneration) && operationGeneration === this.operationGeneration;
  }

  private isOperationCurrent(lifecycleGeneration: number, operationGeneration: number): boolean {
    return this.isRenderCurrent(lifecycleGeneration, operationGeneration)
      && this.questionModal === null
      && !this.output?.isBlocked()
      && !this.draftWriting
      && this.draftInsertionAttempt === null;
  }

  private failBootstrap(message: string, lifecycleGeneration: number): void {
    if (!this.isLifecycleCurrent(lifecycleGeneration)) return;
    this.options.notify(message);
    this.dispose();
    this.options.onRequestClose();
  }

  private closeFillModal(): void {
    if (this.fillModal === null) return;
    const modal = this.fillModal;
    this.fillModal = null;
    modal.close();
  }

  private buildDom(rootEl: HTMLElement): void {
    rootEl.empty();
    rootEl.addClass('rp-runner-session-root');
    // Programmatic focus target for the runner keymap; keeps the root out of the
    // Tab order while still letting the host return focus after a rerender.
    rootEl.setAttribute('tabindex', '-1');

    if (!this.options.integrated) {
      const header = rootEl.createDiv({ cls: 'rp-runner-session-header' });
      this.headerEl = header;
      const title = header.createDiv({ cls: 'rp-runner-session-title' });
      title.createSpan({
        cls: 'rp-runner-session-title-text',
        text: protocolDisplayName(this.options.protocolPath),
        attr: { title: this.options.protocolPath },
      });
      this.renderProgress = createProgressBar(header, this.options.t);
    }

    this.contentEl = rootEl.createDiv({ cls: 'rp-runner-session-content' });
    this.contentEl.createEl('p', {
      text: this.options.t('protocolRunner.starting'),
      cls: CSS_CLASS.EMPTY_STATE_BODY,
    });
    this.actionsEl = rootEl.createDiv({ cls: 'rp-runner-session-actions' });
    if (this.options.isRunnerDraftEnabled?.() !== false) {
      const draftEl = (this.options.integrated?.draftParent ?? rootEl).createDiv({ cls: 'rp-runner-draft-container' });
      let wasDirty = false;
      this.conclusionDraft = new RunnerConclusionDraft(
        draftEl, this.options.t, () => { void this.insertConclusionDraft(); },
        () => {
          this.clearCompletionTimer();
          // Only a change of insertion eligibility can affect the hints while typing.
          const dirty = this.hasUninsertedDraft();
          if (dirty === wasDirty) return;
          wasDirty = dirty;
          this.renderShortcuts();
        },
        this.options.getRunnerDraftScale?.(),
        this.options.getShortcuts,
      );
    }
    const footer = rootEl.createDiv({ cls: 'rp-runner-session-footer' });
    this.renderHints = createKeyHints(footer, this.options.t);
    if (!this.options.integrated) {
      this.footerBtnRowEl = footer.createDiv({ cls: 'rp-runner-session-footer-btn-row' });
      this.renderFooterCloseButton();
    }
  }

  private render(requests: RenderRequests = {}): void {
    try {
      this.renderState(requests);
    } finally {
      this.finalizeRender();
    }
  }

  /** Both projections must reject events and timers from a previous render. */
  private optionHost(lifecycleGeneration: number, operationGeneration: number, focusRequest?: string): OptionHost {
    return {
      t: this.options.t,
      bindClick: (element, handler) => element.addEventListener('click', handler),
      bindInput: (element, handler) => element.addEventListener('input', handler),
      bindKeydown: (element, handler) => element.addEventListener('keydown', handler),
      registerOption: (option) => this.renderedOptions.push(option),
      renderError: (messages) => this.renderError(messages),
      getAnswerDraft: (answerId) => this.answerDrafts.get(answerId),
      getAnswerError: (answerId) => this.answerDrafts.isInvalid(answerId)
        ? this.options.t('protocolRunner.freeTextBlankError') : undefined,
      onAnswerDraftChange: (answerNode, value) => {
        if (!this.isOperationCurrent(lifecycleGeneration, operationGeneration)) return false;
        this.handleAnswerDraftChange(answerNode.id, value);
        return true;
      },
      getAnswerFocusRequest: () => focusRequest ?? null,
      requestAnswerFocus: (answerId, textarea, explicit) => {
        if (explicit || !this.initiallyFocusedAnswers.has(answerId)) {
          this.pendingAnswerFocus = { answerId, textarea, explicit };
        }
      },
      scheduleTextareaResize: (textarea, resize) => this.textareaResizes.set(textarea, resize),
    };
  }

  private getWriteStatus(): WriteStatus | null {
    if (this.draftWriting || this.output?.isWriting()) return { kind: 'writing' };
    if (this.output?.isBlocked()) {
      return { kind: this.output.isUncertain() ? 'uncertain' : 'failed', text: this.output.getPendingText() };
    }
    if (this.draftInsertionAttempt !== null) return { kind: 'draft', text: this.draftInsertionAttempt.text };
    return null;
  }

  private renderState({ focusRequest, pickedTemplate }: RenderRequests): void {
    if (!this.mounted || this.contentEl === null || this.actionsEl === null) return;
    // Carry an unfired validation request only while its field is still projected.
    if (this.pendingAnswerFocus?.explicit) focusRequest ??= this.pendingAnswerFocus.answerId;
    const active = currentActiveElement();
    this.focusWasInsideBeforeRender = active !== null
      && this.rootEl !== null
      && active !== (typeof document === 'undefined' ? null : document.body)
      && this.rootEl.contains(active as Node);

    const lifecycleGeneration = this.lifecycleGeneration;
    const operationGeneration = ++this.operationGeneration;
    this.clearCompletionTimer();
    this.clearPendingAnswerFields();
    this.disposeSnippetPicker();
    this.closeFillModal();

    const state = this.runner.getState();
    const write = this.getWriteStatus();
    this.conclusionDraft?.setBusy((write !== null && write.kind !== 'draft')
      || state.status === 'awaiting-snippet-fill');
    this.renderProgress?.(this.progress?.percent(state) ?? 0);
    this.contentEl.empty();
    this.actionsEl.removeAttribute('aria-busy');
    this.actionsEl.empty();
    this.renderedOptions = [];

    const hasActions = write !== null
      ? write.kind !== 'writing'
      : state.status === 'at-node' || state.status === 'awaiting-loop-pick';
    this.rootEl?.toggleClass('rp-state-actions', hasActions);
    this.rootEl?.toggleClass('rp-state-content-only', !hasActions);
    if (this.options.integrated) {
      this.updateCompletionColor(!write && state.status === 'complete'
        && (!this.selfCheckEnabled || this.checkedSelfCheckItems.size === this.selfCheckItems.length));
    }

    if (this.footerBtnRowEl !== null) {
      this.footerBtnRowEl.empty();
      this.renderFooterCloseButton();
    }

    if (write !== null) {
      const isCurrent = () => this.isRenderCurrent(lifecycleGeneration, operationGeneration);
      renderWriteStatus(this.contentEl, this.actionsEl, write, {
        t: this.options.t,
        onRetry: () => {
          if (!isCurrent()) return;
          if (write.kind === 'draft') void this.insertConclusionDraft();
          else void this.flushOutput(lifecycleGeneration);
        },
        onCopy: (text) => { if (isCurrent()) void this.copyRecoveryText(text); },
      });
      return;
    }

    const choose = (choice: AnswerNode | RPEdge, value?: string): void | Promise<void> => {
      if (!this.isOperationCurrent(lifecycleGeneration, operationGeneration)) return;
      return this.handleAnswerClick(choice, value);
    };
    switch (state.status) {
      case 'idle':
        this.contentEl.createEl('p', {
          text: this.options.t('protocolRunner.starting'),
          cls: CSS_CLASS.EMPTY_STATE_BODY,
        });
        return;

      case 'at-node': {
        const result = renderQuestionAtNode(
          this.contentEl,
          this.actionsEl,
          this.graph,
          state,
          {
            ...this.optionHost(lifecycleGeneration, operationGeneration, focusRequest),
            onSubmitFreeText: choose,
            onChooseAnswer: choose,
            onChooseQuestionBranch: (edge) => {
              if (!this.isOperationCurrent(lifecycleGeneration, operationGeneration)) return;
              this.runner.chooseQuestionBranch(edge.id);
              if (this.deferredOpening !== null && this.runner.getState().status !== 'error') {
                void this.appendToTargetNote(null, lifecycleGeneration);
              } else {
                this.render();
              }
            },
            onChooseSnippetBranch: (snippetNode, isFileBound) => {
              if (!this.isOperationCurrent(lifecycleGeneration, operationGeneration)) return;
              // The clicked button will be removed. Give the dialog a stable
              // return target, also covering direct files that need no dialog.
              if (this.options.integrated) this.rootEl?.focus({ preventScroll: true });
              if (isFileBound) {
                this.runner.pickFileBoundSnippet(
                  state.currentNodeId,
                  snippetNode.id,
                  snippetNode.radiprotocol_snippetPath as string,
                );
              } else {
                this.runner.chooseSnippetBranch(snippetNode.id);
              }
              this.render();
            },
          },
        );
        if (result === 'error') return;
        if (result === 'not-question') {
          this.contentEl.createEl('p', {
            text: this.options.t('protocolRunner.processing'),
            cls: CSS_CLASS.EMPTY_STATE_BODY,
          });
        }

        if (result === 'rendered') {
          // History also applies to a standalone free-text start; Skip only applies to questions.
          this.renderFooterIcons(state.canStepBack, this.canSkipCurrentQuestion(state), state.canRedo);
        }
        return;
      }

      case 'awaiting-snippet-pick':
        this.contentEl.createEl('p', {
          text: this.options.t('protocolRunner.loadingSnippets'),
          cls: CSS_CLASS.EMPTY_STATE_BODY,
        });
        this.mountSnippetPicker(state, lifecycleGeneration, operationGeneration);
        return;

      case 'awaiting-loop-pick': {
        const rendered = renderLoopPicker(
          this.contentEl,
          this.actionsEl,
          this.graph,
          state,
          {
            ...this.optionHost(lifecycleGeneration, operationGeneration, focusRequest),
            onSubmitFreeText: choose,
            onChooseLoopBranch: (edge) => choose(edge),
          },
        );
        if (rendered) this.renderFooterIcons(state.canStepBack, false, state.canRedo);
        return;
      }

      case 'awaiting-snippet-fill':
        renderSnippetFillLoading(this.contentEl);
        this.renderFooterIcons(state.canStepBack, false, state.canRedo);
        if (pickedTemplate?.path === state.snippetId) {
          void this.insertSnippet(pickedTemplate, lifecycleGeneration, operationGeneration);
        } else {
          void this.resolveSnippetFill(state.snippetId, this.contentEl, lifecycleGeneration, operationGeneration);
        }
        return;

      case 'complete':
        if (!this.selfCheckEnabled || this.selfCheckItems.length === 0) {
          if (!this.options.integrated) {
            renderCompleteHeading(this.contentEl);
            if (!this.conclusionDraft?.getText().trim()) this.scheduleCompletionClose(lifecycleGeneration, operationGeneration);
          }
        } else {
          this.renderSelfCheckCompletion(
            this.contentEl,
            lifecycleGeneration,
            operationGeneration,
          );
        }
        return;

      case 'error':
        this.renderError([state.message]);
        return;

      default: {
        const exhaustive: never = state;
        return exhaustive;
      }
    }
  }

  /** Runs after every state render: badges, hint row, and optional focus restore. */
  private finalizeRender(): void {
    if (!this.mounted) {
      this.focusAfterRender = false;
      this.focusWasInsideBeforeRender = false;
      return;
    }
    this.scheduleAnswerFields();
    this.renderShortcuts();
    if (this.getWriteStatus()?.kind !== 'writing') this.options.integrated?.surface.afterRender();
    const shouldRestoreFocus = this.focusAfterRender || this.focusWasInsideBeforeRender;
    this.focusAfterRender = false;
    this.focusWasInsideBeforeRender = false;
    if (!shouldRestoreFocus || this.snippetModal !== null) return;
    const lifecycleGeneration = this.lifecycleGeneration;
    // Deferred: the answer-focus timer scheduled during the render runs first, so
    // a projected free-text field keeps the caret instead of the root.
    globalThis.setTimeout(() => {
      if (this.isLifecycleCurrent(lifecycleGeneration)) this.focusRootIfFree();
    }, 0);
  }

  renderShortcuts(): void {
    if (!this.mounted || (this.output?.isWriting() && this.renderedOptions.length)) return;
    const context = this.buildKeyContext();
    applyOptionBadges(this.renderedOptions, context.mode === 'ready');
    this.renderHints?.(this.hintsVisible ? context : null, this.options.getShortcuts?.());
  }

  /** Focuses the root only when focus is free or already inside the runner. */
  private focusRootIfFree(): void {
    const root = this.rootEl;
    if (root === null) return;
    const active = currentActiveElement();
    const body = typeof document === 'undefined' ? null : document.body;
    if (active !== null && active !== body) {
      const insideRoot = root.contains(active as Node);
      if (insideRoot && active !== root) return;
      if (!insideRoot) return;
    }
    root.focus({ preventScroll: true });
  }

  private renderFooterCloseButton(): void {
    if (this.footerBtnRowEl === null) return;
    const closeButton = this.footerBtnRowEl.createEl('button', {
      cls: 'rp-runner-session-close-btn rp-runner-icon-btn',
    });
    setIcon(closeButton, 'x');
    closeButton.setAttribute('aria-label', this.options.t('protocolRunner.closeProtocol'));
    closeButton.addEventListener('click', () => this.requestClose());
  }

  private renderFooterIcons(showBack: boolean, showSkip: boolean, showRedo: boolean): void {
    if (this.footerBtnRowEl === null) return;
    const lifecycleGeneration = this.lifecycleGeneration;
    const operationGeneration = this.operationGeneration;
    const question = this.editableQuestion(this.runner.getState());
    const onEdit = question ? () => this.openQuestionEditor(question) : undefined;
    renderRunnerFooter(this.footerBtnRowEl, {
      bindClick: (element, handler) => element.addEventListener('click', (event) => {
        if (this.isOperationCurrent(lifecycleGeneration, operationGeneration)) handler(event);
      }),
    }, {
      showBack, showSkip, showRedo, onEdit,
      onBack: () => this.navigateHistory('back'),
      onRedo: () => this.navigateHistory('redo'),
      onSkip: () => { void this.handleSkipClick(); },
      t: this.options.t,
    });
  }

  private parseGraph(content: string): ParseResult {
    const parsed = this.options.protocolDocumentParser.parse(content, this.options.protocolPath);
    if (!parsed.success) return parsed;
    const errors = new GraphValidator({
      snippetFileProbe: path => this.options.app.vault.getAbstractFileByPath(path) !== null,
      snippetFolderPath: this.options.getSnippetFolderPath(),
      t: this.options.t,
    }).validate(parsed.graph);
    return errors.length ? { success: false, error: errors.join('\n') } : parsed;
  }

  private editableQuestion(state: RunnerState): QuestionNode | undefined {
    const id = state.status === 'at-node' ? state.currentNodeId : state.status === 'awaiting-loop-pick' ? state.nodeId : null;
    const question = id === null ? undefined : this.graph?.nodes.get(id);
    return question?.kind === 'question' && this.editRevision !== null && this.canEditProtocol() ? question : undefined;
  }

  private canEditProtocol(): boolean {
    const { protocolPath, protocolDocumentStore, getProtocolFolderPath, app } = this.options;
    const root = getProtocolFolderPath?.();
    return protocolDocumentStore.update !== undefined
      && protocolPath.endsWith('.rp.json') && root !== undefined && !isLibraryManagedPath(protocolPath, root)
      && this.protocolFile?.path === protocolPath && app.vault.getAbstractFileByPath(protocolPath) === this.protocolFile;
  }

  private openQuestionEditor(question: QuestionNode): void {
    const graph = this.graph;
    if (!graph || this.hasOpenChildModal() || !this.canEditProtocol()) return;
    const { app, t, protocolPath, protocolDocumentStore: store, snippetService } = this.options;
    const lifecycle = this.lifecycleGeneration;
    const operation = this.operationGeneration;
    const snippetFolderPath = this.options.getSnippetFolderPath();
    const current = () => this.isRenderCurrent(lifecycle, operation) && this.questionModal === modal;
    const modal: RunnerQuestionModal = new RunnerQuestionModal(app, {
      graph, question, t, snippetService, snippetFolderPath,
      save: async edit => {
        if (!current() || !this.canEditProtocol() || !store.update) return t('runnerEdit.conflict');
        let validated: ProtocolGraph | undefined;
        try {
          const saved = await store.update(protocolPath, doc => {
            // Recheck identity, ownership and graph revision inside the per-file lock.
            if (!current() || !this.canEditProtocol() || doc === null || questionEditRevision(doc) !== this.editRevision
              || (edit.additions.some(option => option.kind === 'snippet') && snippetFolderPath !== this.options.getSnippetFolderPath())) {
              throw new QuestionEditFailure(t('runnerEdit.conflict'));
            }
            for (const id of edit.removeIds) {
              if (id === this.options.startNodeId || this.runner.needsNode(id) || !isBlankAnswer(this.answerDrafts.get(id))) {
                throw new QuestionEditFailure(t('runnerEdit.inUse'));
              }
            }
            const candidate = applyQuestionEdit(doc, graph, question, edit);
            for (const option of edit.additions) {
              if (option.kind === 'snippet' && option.target === 'folder'
                && !(app.vault.getAbstractFileByPath(`${snippetFolderPath}/${option.relativePath}`) instanceof TFolder)) {
                throw new QuestionEditFailure(t('runnerEdit.pickSnippet'));
              }
            }
            const parsed = this.parseGraph(JSON.stringify(candidate));
            if (!parsed.success) throw new QuestionEditFailure(parsed.error);
            validated = parsed.graph;
            return candidate;
          });
          if (!current()) return null;
          if (!validated) return t('runnerEdit.failed');
          this.editRevision = questionEditRevision(saved);
        } catch (error) {
          return error instanceof QuestionEditFailure ? error.message : t('runnerEdit.failed');
        }
        // The current step and Back destinations survived. Never replay accepted output.
        this.graph = validated;
        this.runner.setGraph(validated);
        this.progress = new RunnerProgress(validated, this.options.startNodeId, this.progress?.percent(this.runner.getState()));
        return null;
      },
      onDismiss: saved => {
        if (!current()) return;
        this.questionModal = null;
        if (saved) {
          this.focusAfterRender = true;
          this.render();
          this.options.onProtocolEdited?.(protocolPath);
        } else {
          this.focusRootIfFree();
        }
      },
    });
    this.questionModal = modal;
    modal.open();
  }

  private readRunnerConfiguration(content: string): void {
    this.selfCheckItems = [];
    this.selfCheckEnabled = false;
    this.conclusionBlocks = [];
    try {
      const raw = JSON.parse(content) as {
        selfCheckItems?: unknown;
        selfCheckEnabled?: unknown;
        conclusionDraftItems?: unknown;
        conclusionDraftBlocks?: unknown;
      };
      // A read-only session must not become editable if the library root changes later.
      if (isProtocolDocumentV1(raw) && this.canEditProtocol()) this.editRevision = questionEditRevision(raw);
      if (Array.isArray(raw.selfCheckItems)) {
        this.selfCheckItems = raw.selfCheckItems
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter((item) => item.length > 0);
      }
      this.selfCheckEnabled = raw.selfCheckEnabled === true;
      this.conclusionBlocks = readConclusionBlocks(raw);
    } catch {
      this.selfCheckItems = [];
      this.selfCheckEnabled = false;
      this.conclusionBlocks = [];
    }
  }

  private scheduleCompletionClose(
    lifecycleGeneration: number,
    operationGeneration: number,
  ): void {
    this.clearCompletionTimer();
    this.completionTimer = globalThis.setTimeout(() => {
      this.completionTimer = null;
      if (this.isOperationCurrent(lifecycleGeneration, operationGeneration) && !this.hasCloseProtection()) {
        this.options.onRequestClose();
      }
    }, 0);
  }

  private clearCompletionTimer(): void {
    if (this.completionTimer === null) return;
    globalThis.clearTimeout(this.completionTimer);
    this.completionTimer = null;
  }

  private updateCompletionColor(done: boolean): void {
    this.rootEl?.toggleClass('rp-integrated-complete', done);
    // Obsidian turns aria-label into a visible hover tooltip.
    if (done) this.rootEl?.setAttribute('aria-description', this.options.t('integratedRunner.complete'));
    else this.rootEl?.removeAttribute('aria-description');
  }

  private renderSelfCheckCompletion(
    container: HTMLElement,
    lifecycleGeneration: number,
    operationGeneration: number,
  ): void {
    if (!this.options.integrated) renderCompleteHeading(container);
    const checklist = container.createDiv({ cls: 'rp-runner-session-self-check' });
    checklist.createEl('h4', { text: this.options.t('selfCheck.title') });
    const checked = this.checkedSelfCheckItems;
    this.selfCheckItems.forEach((item, index) => {
      const label = checklist.createEl('label', {
        cls: 'rp-runner-session-self-check-item',
      });
      const checkbox = label.createEl('input', { type: 'checkbox' });
      checkbox.checked = checked.has(index);
      label.createSpan({ text: item });
      checkbox.addEventListener('change', () => {
        if (!this.isOperationCurrent(lifecycleGeneration, operationGeneration)) return;
        if (checkbox.checked) checked.add(index);
        else checked.delete(index);
        const done = checked.size === this.selfCheckItems.length;
        if (this.options.integrated) this.updateCompletionColor(done);
        else if (done && !this.hasCloseProtection()) this.options.onRequestClose();
      });
    });
  }

  private async copyRecoveryText(text: string): Promise<void> {
    const generation = this.lifecycleGeneration;
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch { /* Clipboard access can be denied. Keep recovery available. */ }
    if (this.isLifecycleCurrent(generation)) {
      this.options.notify(this.options.t(copied ? 'selfCheck.copied' : 'selfCheck.copyFailed'));
    }
  }

  private async insertConclusionDraft(): Promise<void> {
    const draft = this.conclusionDraft;
    if (!this.mounted || this.questionModal !== null || draft === null || this.options.integrated?.surface.answering
      || this.draftWriting || this.output?.isBlocked()
      || this.runner.getState().status === 'awaiting-snippet-fill') return;
    const text = this.draftInsertionAttempt?.text ?? draft.getText();
    if (text.trim() === '') return;
    const lifecycleGeneration = this.lifecycleGeneration;
    this.draftWriting = true;
    this.clearCompletionTimer();
    try {
      // Replace recovery controls immediately, but leave a normal question intact on first insertion.
      if (this.draftInsertionAttempt !== null) this.render();
      else {
        draft.setBusy(true);
        this.renderShortcuts();
      }
      await this.options.withTargetNoteLock(this.options.targetNote.path, async () => {
        if (!this.isLifecycleCurrent(lifecycleGeneration)) return;
        const target = this.draftTarget?.resolve();
        if (target === null || target === undefined) {
          this.options.notify(this.options.t('runnerDraft.noEditor'));
          return;
        }
        const { editor } = target;
        const previous = this.draftInsertionAttempt;
        if (this.options.app.vault.getAbstractFileByPath(this.options.targetNote.path) !== this.options.targetNote) {
          throw new Error('Bound note is no longer available');
        }
        // As with automatic output, any changed snapshot is uncertain, even
        // in the same editor. Never reinsert or acknowledge removed output.
        if (previous !== null && previous.content !== editor.getValue()) {
          this.options.notify(this.options.t('runnerDraft.insertUncertain'));
          return;
        }
        if (previous === null) {
          const content = this.options.integrated ? editor.getValue() : null;
          const cursor = content === null ? editor.getCursor('head') : editor.offsetToPos(content.length);
          const offset = editor.posToOffset(cursor);
          const gap = !content || content.endsWith('\n\n') ? '' : content.endsWith('\n') ? '\n' : '\n\n';
          const attempt = { editor, text, content: null as string | null, applied: false };
          this.draftInsertionAttempt = attempt;
          editor.replaceRange(gap + text, cursor);
          attempt.applied = true;
          attempt.content = editor.getValue();
          editor.setCursor(editor.offsetToPos(offset + gap.length + text.length));
        }
        // Obsidian debounces autosave by two seconds. Flush inside the same
        // note lock before a following Runner append can read stale disk data.
        await target.save();
        if (this.isLifecycleCurrent(lifecycleGeneration)) {
          this.draftInsertionAttempt = null;
          draft.markInserted(previous?.text ?? text);
        }
      });
    } catch (error) {
      if (this.isLifecycleCurrent(lifecycleGeneration)) {
        console.error('[Protocol Former] Failed to insert conclusion draft', error);
        this.options.notify(this.options.t('runnerDraft.insertFailed'));
      }
    } finally {
      this.draftWriting = false;
      if (this.isLifecycleCurrent(lifecycleGeneration)) this.render();
    }
  }

  private handleAnswerDraftChange(answerId: string, value: string): void {
    this.answerDrafts.edit(answerId, value);
    this.clearCompletionTimer();
    this.initiallyFocusedAnswers.add(answerId);
    this.pendingAnswerFocus = null;
  }

  private async handleAnswerClick(choice: AnswerNode | RPEdge, submittedText?: string): Promise<void> {
    const lifecycleGeneration = this.lifecycleGeneration;
    const operationGeneration = this.operationGeneration;
    this.pendingAnswerFocus = null;

    // Drafts belong to answers, but parallel loop branches must keep their exact edge identity.
    const isLoop = 'toNodeId' in choice;
    const target = isLoop ? this.graph?.nodes.get(choice.toNodeId) : choice;
    const freeText = target?.kind === 'answer' && target.freeText === true ? target : undefined;
    if (freeText && !this.answerDrafts.validate(freeText.id, submittedText)) {
      this.render({ focusRequest: freeText.id });
      return;
    }

    const beforeText = this.extractAccumulatedText(this.runner.getState());
    const accepted = isLoop
      ? this.runner.chooseLoopBranch(choice.id, submittedText)
      : this.runner.chooseAnswer(choice.id, submittedText);
    if (!accepted) return;
    if (freeText) this.answerDrafts.accept(freeText.id);
    await this.finishAdvance(beforeText, lifecycleGeneration, operationGeneration);
  }

  /** One timer per render. Typing cancels only focus, not the pending resizes. */
  private scheduleAnswerFields(): void {
    if (this.textareaResizes.size === 0) return;
    const lifecycle = this.lifecycleGeneration;
    const operation = this.operationGeneration;
    this.answerFieldsTimer = globalThis.setTimeout(() => {
      this.answerFieldsTimer = null;
      if (!this.isOperationCurrent(lifecycle, operation)) return;
      for (const [textarea, resize] of this.textareaResizes) {
        if (this.rootEl?.contains(textarea)) resize();
      }
      this.textareaResizes.clear();
      const focus = this.pendingAnswerFocus;
      this.pendingAnswerFocus = null;
      if (focus && this.rootEl?.contains(focus.textarea)) {
        this.initiallyFocusedAnswers.add(focus.answerId);
        focus.textarea.focus();
      }
    }, 0);
  }

  private clearPendingAnswerFields(): void {
    if (this.answerFieldsTimer !== null) globalThis.clearTimeout(this.answerFieldsTimer);
    this.answerFieldsTimer = null;
    this.textareaResizes.clear();
    this.pendingAnswerFocus = null;
  }

  /** Manual text is a native edit, not a second output delta. Flush the opening
   * first, then advance by the existing Skip path only for this exact step. */
  private async manualAnswer(): Promise<void> {
    const surface = this.options.integrated?.surface;
    const life = this.lifecycleGeneration;
    if (!surface || !this.isOperationCurrent(life, this.operationGeneration)) return;
    if (surface.answering) { surface.finishManual(); return; }
    if (!surface.available) { this.options.notify(this.options.t('runnerDraft.noEditor')); return; }
    if (this.deferredOpening) {
      await this.appendToTargetNote(null, life);
      if (!this.isLifecycleCurrent(life) || this.getWriteStatus() || !this.canSkipCurrentQuestion(this.runner.getState())) return;
      const active = currentActiveElement();
      if (active && active !== document.body && !this.rootEl?.contains(active)) return;
    }
    const operation = this.operationGeneration;
    surface.beginManual(() => {
      if (!this.isOperationCurrent(life, operation)) return;
      this.focusAfterRender = true;
      void this.handleSkipClick();
    }, () => {
      if (this.isRenderCurrent(life, operation)) this.conclusionDraft?.setBusy(false);
    });
    if (surface.answering) this.conclusionDraft?.setBusy(true);
  }

  private async handleSkipClick(): Promise<void> {
    const lifecycleGeneration = this.lifecycleGeneration;
    const operationGeneration = this.operationGeneration;
    const beforeText = this.extractAccumulatedText(this.runner.getState());
    this.runner.skip();
    await this.finishAdvance(beforeText, lifecycleGeneration, operationGeneration);
  }

  /** A write owns the next render; a textless advance still needs one. */
  private async finishAdvance(beforeText: string, lifecycleGeneration: number, operationGeneration: number): Promise<void> {
    const delta = this.captureAccumulatorDelta(beforeText);
    await this.appendToTargetNote(delta, lifecycleGeneration);
    if (this.isOperationCurrent(lifecycleGeneration, operationGeneration)) this.render();
  }

  private extractAccumulatedText(state: RunnerState): string {
    switch (state.status) {
      case 'at-node':
      case 'awaiting-loop-pick':
      case 'awaiting-snippet-pick':
      case 'awaiting-snippet-fill':
        return state.accumulatedText;
      case 'complete':
        return state.finalText;
      case 'idle':
      case 'error':
        return '';
      default: {
        const exhaustive: never = state;
        return exhaustive;
      }
    }
  }

  private captureAccumulatorDelta(beforeText: string): AccumulatorDelta | null {
    const afterText = this.extractAccumulatedText(this.runner.getState());
    if (afterText.length <= beforeText.length) return null;
    if (!afterText.startsWith(beforeText)) {
      console.warn('[Protocol Former] Text changed non-monotonically, skipping append');
      return null;
    }
    const text = afterText.slice(beforeText.length);
    const hasSyntheticLeadingSeparator = beforeText.length > 0;
    return {
      text,
      // TextAccumulator prefixes every non-first chunk with its effective
      // separator. A first chunk has no generated prefix, so any leading
      // whitespace there is authored and must never be de-duplicated.
      hasSyntheticLeadingSeparator,
      separator: hasSyntheticLeadingSeparator
        ? (text.startsWith('\n') ? '\n' : ' ')
        : this.runner.getInitialTextSeparator(),
    };
  }

  private async appendToTargetNote(
    delta: AccumulatorDelta | null,
    lifecycleGeneration: number,
  ): Promise<void> {
    if (!this.isLifecycleCurrent(lifecycleGeneration) || this.output === null) return;
    const opening = this.deferredOpening;
    // Queue one delta: the opening owns the note boundary, while the advance
    // already owns the separator between its text and the opening.
    const accepted = opening === null ? delta : { ...opening, text: opening.text + (delta?.text ?? '') };
    if (accepted === null) return;
    this.output.accept(accepted);
    this.deferredOpening = null;
    await this.flushOutput(lifecycleGeneration);
  }

  private async flushOutput(lifecycleGeneration: number): Promise<void> {
    if (!this.isLifecycleCurrent(lifecycleGeneration) || this.output === null || this.output.isWriting()) return;
    const output = this.output;
    const flushing = output.flush();
    if (this.renderedOptions.length) {
      // Freeze this projection until acknowledgement. Replacing it with a busy
      // screen even for a single frame collapses the options and moves the draft.
      ++this.operationGeneration;
      this.clearPendingAnswerFields();
      this.actionsEl?.setAttribute('aria-busy', 'true');
      for (const option of this.renderedOptions) {
        if (option.keyboardElement) (option.keyboardElement as HTMLTextAreaElement).readOnly = true;
      }
      // insertConclusionDraft checks the output lock too. Avoid flashing its
      // button between disabled and enabled on every answer.
    } else {
      // Startup, snippet pickers and recovery must still retire their controls.
      this.render();
    }
    try {
      await flushing;
    } catch (error) {
      if (!this.isLifecycleCurrent(lifecycleGeneration)) return;
      console.error('[Protocol Former] Failed to append runner output to bound note', error);
      this.options.notify(this.options.t('inlineRunner.noteWriteFailed'));
    }
    if (this.isLifecycleCurrent(lifecycleGeneration)) this.render();
  }

  private mountSnippetPicker(
    state: Extract<RunnerState, { status: 'awaiting-snippet-pick' }>,
    lifecycleGeneration: number,
    operationGeneration: number,
  ): void {
    const isCurrent = () => this.isOperationCurrent(lifecycleGeneration, operationGeneration);
    if (this.contentEl === null || !isCurrent()) return;
    let zone = this.contentEl;
    if (this.options.integrated) {
      const title = this.options.t('insertSnippet.title');
      this.contentEl.empty();
      const reopen = this.contentEl.createEl('button', { text: title });
      reopen.addEventListener('click', () => { if (isCurrent() && !this.snippetModal) this.render(); });
      const modal: RunnerSnippetModal = new RunnerSnippetModal(this.options.app, title, () => {
        if (this.snippetModal !== modal) return;
        this.snippetModal = null;
        this.disposeSnippetPicker();
        if (!isCurrent()) return;
        if (state.canStepBack) {
          this.rootEl?.focus({ preventScroll: true });
          this.focusAfterRender = true;
          this.navigateHistory('back');
        } else reopen.focus();
      });
      this.snippetModal = modal;
      modal.open();
      zone = modal.contentEl;
    }
    const pickerModal = this.snippetModal;
    const ownsPicker = () => isCurrent() && pickerModal === this.snippetModal;
    this.snippetTreePicker = renderSnippetPicker(zone, state, {
      app: this.options.app,
      snippetService: this.options.snippetService,
      rootPath: this.options.getSnippetFolderPath(),
      hostClass: pickerModal ? 'rp-insert-snippet-picker-host' : CSS_CLASS.STP_RUNNER_SESSION_HOST,
      copy: {
        notFound: (relativePath) => this.options.t('inlineRunner.snippetNotFound', {
          path: relativePath,
        }),
      },
      t: this.options.t,
      bindClick: (element, handler) => element.addEventListener('click', handler),
      getCurrentNodeId: () => {
        const current = this.runner.getState();
        return current.status === 'awaiting-snippet-pick' ? current.nodeId : null;
      },
      isStillMounted: ownsPicker,
      presentAsyncError: (message) => {
        if (!ownsPicker()) return;
        if (pickerModal) { this.options.notify(message); return; }
        // Rendering invalidates sibling loads and replaces the picker before showing the error.
        this.render();
        this.contentEl?.createEl('p', {
          cls: CSS_CLASS.EMPTY_STATE_BODY,
          text: message,
        });
      },
      onSnippetReady: (snippet): void | Promise<void> => {
        if (!ownsPicker()) return;
        if (pickerModal) {
          this.disposeSnippetPicker();
          this.rootEl?.focus({ preventScroll: true });
        }
        this.runner.pickSnippet(snippet.path);
        const input = snippetForInsertion(snippet);
        if (typeof input === 'string') return this.insertSnippet(input, lifecycleGeneration, operationGeneration);
        // Replace the picker and its handlers before opening the child modal.
        this.render({ pickedTemplate: input });
      },
      onBack: () => { if (isCurrent()) this.navigateHistory('back'); },
      onRedo: () => { if (isCurrent()) this.navigateHistory('redo'); },
    });
  }

  private disposeSnippetPicker(): void {
    this.snippetTreePicker?.unmount();
    this.snippetTreePicker = null;
    const modal = this.snippetModal;
    this.snippetModal = null;
    modal?.close();
  }

  private async resolveSnippetFill(
    snippetId: string,
    questionZone: HTMLElement,
    lifecycleGeneration: number,
    operationGeneration: number,
  ): Promise<void> {
    if (!this.isOperationCurrent(lifecycleGeneration, operationGeneration)) return;
    let resolution: SnippetResolution;
    try {
      resolution = await this.options.snippetService.resolveSnippet(snippetId);
    } catch (error) {
      if (!this.isOperationCurrent(lifecycleGeneration, operationGeneration)) return;
      console.error('[Protocol Former] Failed to resolve runner snippet', error);
      this.renderError([this.options.t('inlineRunner.snippetLoadFailed')]);
      return;
    }
    if (!this.isOperationCurrent(lifecycleGeneration, operationGeneration)) return;

    if (resolution.status === 'missing') {
      renderSnippetFillNotFound(questionZone, snippetId);
      return;
    }
    if (resolution.status === 'legacy-json') {
      renderSnippetFillUnsupportedFormat(questionZone, resolution.path, this.options.t);
      this.navigateHistory('back');
      return;
    }

    await this.insertSnippet(snippetForInsertion(resolution.snippet), lifecycleGeneration, operationGeneration);
  }

  private async insertSnippet(
    input: string | MdTemplateSnippet,
    lifecycleGeneration: number,
    operationGeneration: number,
  ): Promise<void> {
    if (!this.isOperationCurrent(lifecycleGeneration, operationGeneration)) return;
    const state = this.runner.getState();
    if (state.status !== 'awaiting-snippet-fill') return;
    let text: string;
    if (typeof input === 'string') {
      text = input;
    } else {
      const modal = new SnippetFillInModal(this.options.app, input, this.options.t);
      this.fillModal = modal;
      try {
        modal.open();
        // Cancelling skips this snippet. Back and disposal invalidate the entire operation.
        text = (await modal.result) ?? '';
      } finally {
        if (this.fillModal === modal) this.fillModal = null;
      }
      if (!this.isOperationCurrent(lifecycleGeneration, operationGeneration)) return;
    }
    if (this.options.integrated) {
      // Obsidian may return focus to CodeMirror when closing the child dialog.
      // Reclaim it before awaiting the save, never after the user has moved on.
      if (typeof input !== 'string') this.rootEl?.focus({ preventScroll: true });
      this.focusAfterRender = true;
    }
    this.runner.completeSnippet(text);
    await this.finishAdvance(state.accumulatedText, lifecycleGeneration, operationGeneration);
  }

  private renderError(errors: string[]): void {
    if (this.contentEl === null) return;
    this.contentEl.empty();
    const errorPanel = this.contentEl.createDiv({ cls: 'rp-error-panel' });
    renderErrorList(errorPanel, errors, { titleClass: CSS_CLASS.ERROR_TITLE });
  }
}
