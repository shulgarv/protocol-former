import type { TextSeparator } from './text-accumulator';

export interface AccumulatorDelta {
  text: string;
  separator: TextSeparator;
  hasSyntheticLeadingSeparator: boolean;
}

interface OutputAdapter {
  withLock(operation: () => Promise<void>): Promise<void>;
  read(): Promise<string>;
  process(transform: (content: string) => string): Promise<void>;
  recoverApplied?(): Promise<boolean>;
  isCurrent(): boolean;
}

/** Retains accepted output until acknowledged; callers block further actions while pending. */
export class RunnerOutput {
  private pending: AccumulatorDelta | null = null;
  private attemptedContent: string | null = null;
  private writing = false;

  constructor(private readonly adapter: OutputAdapter) {}

  isBlocked(): boolean { return this.pending !== null; }
  isWriting(): boolean { return this.writing; }
  isUncertain(): boolean { return this.attemptedContent !== null && !this.writing; }
  getPendingText(): string { return this.pending?.text ?? ''; }

  accept(delta: AccumulatorDelta): void {
    if (this.pending !== null) throw new Error('Runner output is awaiting acknowledgement');
    if (delta.text !== '') this.pending = delta;
  }

  async flush(): Promise<void> {
    if (this.writing || this.pending === null) return;
    this.writing = true;
    try {
      await this.adapter.withLock(async () => {
        if (!this.adapter.isCurrent() || this.pending === null) return;
        if (this.attemptedContent !== null) {
          const recovered = await this.adapter.recoverApplied?.();
          const current = recovered ? null : await this.adapter.read();
          if (!this.adapter.isCurrent()) return;
          if (!recovered && current !== this.attemptedContent) {
            throw new Error('Runner output application is uncertain');
          }
          this.pending = null;
          this.attemptedContent = null;
          return;
        }
        const { text, separator, hasSyntheticLeadingSeparator } = this.pending;
        await this.adapter.process(current => {
          if (!this.adapter.isCurrent()) throw new Error('Runner session closed');
          let appended = text;
          if (hasSyntheticLeadingSeparator) {
            if (current.endsWith(separator) && text.startsWith(separator)) appended = text.slice(1);
          } else if (current !== '' && !current.endsWith(separator) && !current.endsWith('\n')
            && !text.startsWith(separator) && !/^\r?\n/.test(text)) {
            // The first accumulator chunk has no generated prefix. Join it to
            // a nonempty note without inserting a second boundary or trimming authored text.
            appended = separator + text;
          }
          this.attemptedContent = current + appended;
          return this.attemptedContent;
        });
        this.pending = null;
        this.attemptedContent = null;
      });
    } finally {
      this.writing = false;
    }
  }
}
