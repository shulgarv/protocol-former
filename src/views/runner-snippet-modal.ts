import { Modal, type App } from 'obsidian';

/** Only owns the dialog chrome. The session owns picker lifetime and advances. */
export class RunnerSnippetModal extends Modal {
  constructor(app: App, title: string, private readonly dismissed: () => void) {
    super(app);
    this.modalEl.addClass?.('rp-insert-snippet-modal');
    this.titleEl.setText(title);
  }

  onClose(): void {
    this.dismissed();
    this.contentEl.empty();
  }
}
