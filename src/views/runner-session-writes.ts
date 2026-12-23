import type { App, Editor, EventRef, TFile } from 'obsidian';
import { RunnerOutput } from '../runner/runner-output';
import type { WriteStatus } from '../runner/render/render-write-status';
import { RunnerDraftTarget } from './runner-draft-target';

interface BoundNote {
  app: App;
  targetNote: TFile;
  withTargetNoteLock(path: string, operation: () => Promise<void>): Promise<void>;
}

type DraftResult = 'saved' | 'noEditor' | 'insertUncertain' | 'inactive';

/** One mount owns one target and one set of recovery snapshots. Never reuse them after disposal. */
export class RunnerSessionWrites {
  readonly output: RunnerOutput;
  private readonly target: RunnerDraftTarget;
  private readonly leafRef: EventRef;
  private active = true;
  private draftWriting = false;
  private attempt: { text: string; content: string | null } | null = null;

  constructor(private readonly note: BoundNote) {
    const { app, targetNote } = note;
    const outputTarget = new RunnerDraftTarget(app, targetNote);
    this.target = outputTarget;
    outputTarget.resolve();
    this.leafRef = app.workspace.on('active-leaf-change', () => {
      if (this.active) outputTarget.resolve();
    });
    let appliedEditor: Editor | null = null;
    let appliedContent: string | null = null;
    this.output = new RunnerOutput({
      withLock: (operation) => note.withTargetNoteLock(note.targetNote.path, operation),
      read: () => {
        this.requireBoundFile();
        // Fallback recovery must verify persisted bytes, not another unsaved
        // editor buffer. Live-editor recovery requires a confirmed save.
        return note.app.vault.read(note.targetNote);
      },
      process: async transform => {
        this.requireBoundFile();
        const target = outputTarget.resolve();
        if (target === null) {
          await note.app.vault.process(note.targetNote, current => {
            this.requireBoundFile();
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
        this.requireBoundFile();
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
      isCurrent: () => this.active,
    });
  }

  dispose(): void {
    if (!this.active) return;
    this.active = false;
    this.note.app.workspace.offref(this.leafRef);
    this.target.clear();
    this.attempt = null;
  }

  focus(): boolean {
    return this.active && this.target.focus();
  }

  private requireBoundFile(): void {
    const { app, targetNote } = this.note;
    if (app.vault.getAbstractFileByPath(targetNote.path) !== targetNote) {
      throw new Error('Bound note is no longer available');
    }
  }

  isWriting(): boolean {
    return this.draftWriting || this.output.isWriting();
  }

  isBlocked(): boolean {
    return this.draftWriting || this.attempt !== null || this.output.isBlocked();
  }

  status(): WriteStatus | null {
    if (this.isWriting()) return { kind: 'writing' };
    if (this.output.isBlocked()) {
      return { kind: this.output.isUncertain() ? 'uncertain' : 'failed', text: this.output.getPendingText() };
    }
    return this.attempt === null ? null : { kind: 'draft', text: this.attempt.text };
  }

  async insertDraft(text: string, onStart: () => void): Promise<DraftResult> {
    if (!this.active || this.draftWriting || this.output.isBlocked()) return 'inactive';
    this.draftWriting = true;
    let result: DraftResult = 'inactive';
    try {
      onStart();
      await this.note.withTargetNoteLock(this.note.targetNote.path, async () => {
        if (!this.active) return;
        const target = this.target.resolve();
        if (!target) {
          result = 'noEditor';
          return;
        }
        this.requireBoundFile();
        const { editor } = target;
        // A retry only saves the exact post-insertion snapshot. A failed
        // replaceRange leaves content null: the effect cannot be proven.
        if (this.attempt !== null) {
          if (this.attempt.content !== editor.getValue()) {
            result = 'insertUncertain';
            return;
          }
        } else {
          const content = editor.getValue();
          const cursor = editor.offsetToPos(content.length);
          const offset = editor.posToOffset(cursor);
          const gap = !content || content.endsWith('\n\n') ? '' : content.endsWith('\n') ? '\n' : '\n\n';
          const attempt = { text, content: null as string | null };
          this.attempt = attempt;
          editor.replaceRange(gap + text, cursor);
          attempt.content = editor.getValue();
          editor.setCursor(editor.offsetToPos(offset + gap.length + text.length));
        }
        // Flush inside the same lock before an automatic append can read stale disk data.
        await target.save();
        if (this.active) {
          this.attempt = null;
          result = 'saved';
        }
      });
      return result;
    } finally {
      this.draftWriting = false;
    }
  }
}
