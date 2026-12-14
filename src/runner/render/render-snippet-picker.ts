// The picker loads selections and rejects stale results. The session host owns
// teardown, template prompts, history and writes to the bound note.
import type { App } from 'obsidian';
import type { Snippet } from '../../snippets/snippet-model';
import type { SnippetService } from '../../snippets/snippet-service';
import type { RunnerState } from '../runner-state';
import { defaultT, type Translator } from '../../i18n';
import { CSS_CLASS } from '../../constants/css-classes';
import { SnippetTreePicker } from '../../views/snippet-tree-picker';
import { renderRunnerFooter, type RunnerFooterHost } from './render-footer';

type AwaitingSnippetPickState = Extract<RunnerState, { status: 'awaiting-snippet-pick' }>;

type SnippetPickerHostClass =
  | typeof CSS_CLASS.STP_RUNNER_SESSION_HOST
  | typeof CSS_CLASS.STP_INLINE_HOST
  | 'rp-insert-snippet-picker-host';

/** Host-supplied copy for async errors surfaced by the picker. */
interface SnippetPickerCopy {
  /** Snippet at the picked path could not be loaded. */
  notFound(relativePath: string): string;
}

interface SnippetPickerRenderOptions extends RunnerFooterHost {
  app: App;
  snippetService: SnippetService;
  /** Optional translator for footer aria-labels. */
  t?: Translator;
  /** Vault-relative root path (plugin.settings.snippetFolderPath). */
  rootPath: string;
  /** Host wrapper CSS hook for either the extracted session host or legacy inline host. */
  hostClass: SnippetPickerHostClass;
  /** Copy locale (EN divergence preserved unless explicitly merged). */
  copy: SnippetPickerCopy;
  /** Returns the runner's current awaiting-snippet-pick nodeId, or null if the
   *  state has changed (advanced/stepped-back/error/etc). T-30-04 stale-result guard. */
  getCurrentNodeId(): string | null;
  /** Optional host-ownership guard. The session host supplies its render-operation check. */
  isStillMounted?(): boolean;
  /** Host-controlled async error presentation. Default: empty `questionZone`
   *  and append a `.rp-empty-state-body` paragraph in place. Inline modal
   *  overrides to call its own `render()` first and write to the fresh zone. */
  presentAsyncError?(message: string): void;
  /** Called only for a successful load in the current picker. */
  onSnippetReady(snippet: Snippet): void | Promise<void>;
  /** Host unmounts the picker and restores the previous state. */
  onBack(): void;
  /** Footer redo-button handler. Host calls runner.redo + re-render. */
  onRedo?(): void;
}

export function renderSnippetPicker(
  questionZone: HTMLElement,
  state: AwaitingSnippetPickState,
  options: SnippetPickerRenderOptions,
): SnippetTreePicker {
  const { app, snippetService, rootPath, hostClass, copy } = options;
  const nodeRootRel = state.subfolderPath ?? '';
  const nodeRootAbs = nodeRootRel === '' ? rootPath : `${rootPath}/${nodeRootRel}`;

  questionZone.empty();
  const pickerHost = questionZone.createDiv({ cls: hostClass });

  const nodeId = state.nodeId;
  const isCurrent = () => options.isStillMounted?.() !== false && options.getCurrentNodeId() === nodeId;

  const presentAsyncError = options.presentAsyncError ?? ((message: string) => {
    questionZone.empty();
    questionZone.createEl('p', { cls: CSS_CLASS.EMPTY_STATE_BODY, text: message });
  });

  const modal = hostClass === 'rp-insert-snippet-picker-host';
  let selection = 0;
  const picker = new SnippetTreePicker({
    app,
    snippetService,
    container: pickerHost as unknown as HTMLElement,
    mode: 'file-only',
    rootPath: nodeRootAbs,
    // Keyboard-first runner picker: the caret starts in the search field so the
    // radiologist can type to filter / arrow through snippets right away.
    autoFocusSearch: true,
    hideSearchResultPath: modal,
    t: options.t,
    onSelect: (result) => {
      if (!isCurrent()) return;
      // The modal stays open on load failure; only its latest selection can win.
      const attempt = modal ? ++selection : selection;
      void (async () => {
        const absPath = result.relativePath === ''
          ? nodeRootAbs
          : `${nodeRootAbs}/${result.relativePath}`;
        let snippet: Snippet | null;
        try {
          snippet = await snippetService.load(absPath);
        } catch {
          if (attempt === selection && isCurrent()) presentAsyncError((options.t ?? defaultT)('inlineRunner.snippetLoadFailed'));
          return;
        }
        if (attempt !== selection || !isCurrent()) return;
        if (snippet === null) {
          presentAsyncError(copy.notFound(result.relativePath));
          return;
        }
        await options.onSnippetReady(snippet);
      })();
    },
  });
  void picker.mount().catch(() => {
    if (isCurrent()) presentAsyncError((options.t ?? defaultT)('inlineRunner.snippetLoadFailed'));
  });

  if (!modal) renderRunnerFooter(questionZone, options, {
    showBack: state.canStepBack,
    onBack: options.onBack,
    showRedo: state.canRedo,
    onRedo: options.onRedo,
    t: options.t,
  });

  return picker;
}
