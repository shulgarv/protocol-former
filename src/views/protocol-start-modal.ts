import { App, Modal, SuggestModal, TFile } from 'obsidian';
import type { Translator } from '../i18n';

export interface ProtocolStartAction {
  label: string;
  run: (isLive: () => boolean) => Promise<void>;
}

/** Explicit first-run actions; closing invalidates every outstanding continuation. */
export class ProtocolStartModal extends Modal {
  private live = false;
  private busy = false;
  private child: MarkdownTargetPicker | null = null;

  constructor(app: App, private readonly t: Translator, private readonly message: string, private readonly actions: ProtocolStartAction[], private readonly dismissed: () => void = () => {}) {
    super(app);
  }

  onOpen(): void {
    this.live = true;
    this.titleEl.setText(this.t('firstRun.title'));
    this.contentEl.createEl('p', { text: this.t(this.message) });
    const error = this.contentEl.createEl('p', { attr: { role: 'alert' } });
    const controls = this.contentEl.createDiv({ cls: 'modal-button-container' });
    const buttons: HTMLButtonElement[] = [];
    for (const action of this.actions) {
      const button = controls.createEl('button', { text: this.t(action.label), attr: { type: 'button' } });
      buttons.push(button);
      button.addEventListener('click', () => {
        if (!this.live || this.busy) return;
        this.busy = true;
        for (const control of buttons) control.disabled = true;
        error.setText('');
        void (async () => {
          try { await action.run(() => this.live); }
          catch { if (this.live) error.setText(this.t('firstRun.failed')); }
          finally {
            this.busy = false;
            if (this.live) for (const control of buttons) control.disabled = false;
          }
        })();
      });
    }
  }

  chooseTarget(onChoose: (file: TFile) => Promise<void>): Promise<void> {
    if (!this.live || this.child !== null) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      let selected = false;
      let settled = false;
      const finish = (error?: unknown): void => {
        if (settled) return;
        settled = true;
        this.child = null;
        if (error === undefined) resolve(); else reject(error);
      };
      this.child = new MarkdownTargetPicker(this.app, this.t, file => {
        selected = true;
        if (!this.live) { finish(); return; }
        try { void onChoose(file).then(() => finish(), error => finish(error)); }
        catch (error) { finish(error); }
      }, () => {
        // Selection may be dispatched synchronously just after host close.
        queueMicrotask(() => { if (!selected) finish(); });
      });
      this.child.open();
    });
  }

  onClose(): void {
    if (!this.live) return;
    this.live = false;
    this.child?.close();
    this.child = null;
    this.contentEl.empty();
    this.dismissed();
  }
}

export class MarkdownTargetPicker extends SuggestModal<TFile> {
  private accepting = true;
  constructor(app: App, t: Translator, private readonly choose: (file: TFile) => void, private readonly dismissed: () => void) {
    super(app);
    this.setPlaceholder(t('firstRun.chooseNote'));
  }
  getSuggestions(query: string): TFile[] {
    return this.app.vault.getMarkdownFiles().filter(file => file.path.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
  }
  renderSuggestion(file: TFile, el: HTMLElement): void { el.setText(file.path); }
  onChooseSuggestion(file: TFile): void {
    // Obsidian closes SuggestModal before dispatching selection; the owner is
    // the authoritative lifetime guard for an already-dismissed picker.
    if (!this.accepting) return;
    this.accepting = false;
    this.choose(file);
  }
  onClose(): void {
    // Host selection dispatch is synchronous immediately after close.
    queueMicrotask(() => { this.accepting = false; });
    this.dismissed();
  }
}
