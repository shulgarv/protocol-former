import { TFile, type App, type Vault } from 'obsidian';
import { WriteMutex } from './write-mutex';

export const DEMO_NOTE_FILE = 'Protocol Former demo.md';
export const DEMO_NOTE_MARKER = '<!-- protocol-former-synthetic-demo-v1 -->';
const locks = new WeakMap<Vault, WriteMutex>();

/** No clinical content, overwrites, automatic invocation or settings persistence. */
export async function ensureDemoNote(app: App): Promise<TFile> {
  let mutex = locks.get(app.vault);
  if (mutex === undefined) { mutex = new WriteMutex(); locks.set(app.vault, mutex); }
  return mutex.runExclusive(DEMO_NOTE_FILE, async () => {
    const existing = app.vault.getAbstractFileByPath(DEMO_NOTE_FILE);
    if (existing !== null) {
      if (existing instanceof TFile && (await app.vault.read(existing)).startsWith(DEMO_NOTE_MARKER + '\n')) return existing;
      throw new Error('Demo note filename is already used by another file or folder');
    }
    return app.vault.create(DEMO_NOTE_FILE, `${DEMO_NOTE_MARKER}\n\n`);
  });
}
