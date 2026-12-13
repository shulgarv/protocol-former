/** Whitespace determines validity, never the text written to the report. */
export function isBlankAnswer(value: string | undefined): boolean {
  return value === undefined || value.trim() === '';
}

/** Transient edits belong to the Answer, not to a particular visit or loop edge. */
export class AnswerDrafts {
  private readonly values = new Map<string, string>();
  private readonly unsubmitted = new Set<string>();
  private readonly invalid = new Set<string>();

  get(id: string): string {
    return this.values.get(id) ?? '';
  }

  hasUnsubmitted(): boolean {
    return this.unsubmitted.size > 0;
  }

  isInvalid(id: string): boolean {
    return this.invalid.has(id);
  }

  edit(id: string, value: string): void {
    this.values.set(id, value);
    if (isBlankAnswer(value)) this.unsubmitted.delete(id);
    else this.unsubmitted.add(id);
    this.invalid.delete(id);
  }

  validate(id: string, submittedText: string | undefined): boolean {
    if (!isBlankAnswer(submittedText)) return true;
    this.invalid.add(id);
    return false;
  }

  /** Only runner acceptance transfers ownership of the text to the output queue. */
  accept(id: string): void {
    this.values.delete(id);
    this.unsubmitted.delete(id);
    this.invalid.delete(id);
  }

  clear(): void {
    this.values.clear();
    this.unsubmitted.clear();
    this.invalid.clear();
  }
}
