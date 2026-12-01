import { TFile, type App } from 'obsidian';
import { createEmptyProtocolDocument, isProtocolDocumentV1, type ProtocolDocumentV1 } from './protocol-document';
import { withProtocolFileLock } from './protocol-file-lock';
import { assertNoTraversal } from '../library/library-paths';
import { ensureFolderPath } from '../utils/vault-utils';

export const DEMO_PROTOCOL_FILE = 'Protocol Former demo.rp.json';
const DEMO_PROTOCOL_ID = 'protocol-former-synthetic-demo-v1';

/** Synthetic authored content, not a medical template or a clinical recommendation. */
export function createDemoProtocolDocument(locale: 'en' | 'ru'): ProtocolDocumentV1 {
  const ru = locale === 'ru';
  const doc = createEmptyProtocolDocument(DEMO_PROTOCOL_ID, ru ? 'Демонстрация Protocol Former' : 'Protocol Former demo', undefined, 'demo-start');
  doc.nodes.push(
    { id: 'demo-question', kind: 'question', x: 280, y: 0, width: 280, height: 100, fields: { questionText: ru ? 'Добавить демонстрационный текст в заметку?' : 'Add demo text to the note?' } },
    { id: 'demo-answer', kind: 'answer', x: 640, y: 0, width: 280, height: 100, fields: { displayLabel: ru ? 'Добавить пример' : 'Insert example', answerText: ru ? 'Демонстрационный текст добавлен. Это не медицинское заключение.' : 'Demo text inserted. This is not a medical report.' } },
  );
  doc.edges = [
    { id: 'demo-edge-start', fromNodeId: 'demo-start', toNodeId: 'demo-question' },
    { id: 'demo-edge-answer', fromNodeId: 'demo-question', toNodeId: 'demo-answer' },
  ];
  doc.selfCheckEnabled = false;
  return doc;
}

/** Explicit opt-in only. Vault.create is create-only: never use store.write here. */
export async function ensureDemoProtocol(app: App, folderPath: string, locale: 'en' | 'ru'): Promise<TFile> {
  const root = assertNoTraversal(folderPath.trim());
  const configRoot = app.vault.configDir?.toLowerCase();
  const forbidden = root?.split('/').some(part => ['.radiprotocol', '.git', '.trash'].includes(part.toLowerCase()))
    || (configRoot !== undefined && (root?.toLowerCase() === configRoot || root?.toLowerCase().startsWith(configRoot + '/')));
  if (!root || forbidden || /[:*?"<>|]/.test(root) || Array.from(root).some(char => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) {
    throw new Error('Demo requires a safe vault-relative protocol folder');
  }
  const path = `${root}/${DEMO_PROTOCOL_FILE}`;
  return withProtocolFileLock(app.vault, path, async () => {
    const existing = app.vault.getAbstractFileByPath(path);
    if (existing !== null) {
      if (existing instanceof TFile) {
        const parsed: unknown = JSON.parse(await app.vault.read(existing));
        if (isProtocolDocumentV1(parsed) && parsed.id === DEMO_PROTOCOL_ID) return existing;
      }
      throw new Error('Demo filename is already used by another file or folder');
    }
    await ensureFolderPath(app.vault, root);
    return app.vault.create(path, JSON.stringify(createDemoProtocolDocument(locale), null, 2) + '\n');
  });
}
