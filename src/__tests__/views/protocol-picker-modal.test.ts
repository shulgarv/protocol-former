import { describe, expect, it, vi } from 'vitest';
import { TFile } from 'obsidian';
import { I18nService } from '../../i18n';
import { type InstalledRecord } from '../../library/library-model';
import {
  ProtocolEditorPickerModal, ProtocolPickerSuggestModal,
  type LibraryPickerContext,
} from '../../views/protocol-picker-modal';

// Exercise the real picker methods. SuggestModal owns keyboard selection in
// Obsidian; selecting index 0 here checks its default/Enter handoff contract,
// not the host's key events, focus or rendering.
function file(path: string): TFile {
  const leaf = path.split('/').pop()!;
  return Object.assign(new TFile(), { path, extension: 'json', basename: leaf.slice(0, -5) });
}
const i18n = new I18nService('en');
const t = i18n.t.bind(i18n);
function editor(files: TFile[], context?: LibraryPickerContext) {
  const open = vi.fn(); const create = vi.fn();
  const modal = new ProtocolEditorPickerModal({} as never, files, t, open, create, context);
  return { modal, open, create };
}
class Row {
  children: Row[] = [];
  text = '';
  tag = '';
  cls = '';
  createEl(tag: string, opts: { text?: string; cls?: string } = {}) {
    const child = new Row(); child.tag = tag; child.text = opts.text ?? ''; child.cls = opts.cls ?? '';
    this.children.push(child); return child;
  }
  setText(text: string) { this.text = text; }
}
function libraryContext(protocol: TFile): LibraryPickerContext {
  const record: InstalledRecord = {
    schema: 'radiprotocol.installed-record', version: 1, packageId: 'synthetic-package', releaseVersion: '1.0.0',
    installedAt: '2026-11-30T00:00:00Z', protocolPath: protocol.path,
    snippetNamespace: 'Snippets/library/synthetic-package/1.0.0', snippetFiles: [], protocolSha256: 'a'.repeat(64),
  };
  return { protocolRoot: 'Protocols', installedRecords: [record] };
}

describe('ProtocolEditorPickerModal — existing before explicit create', () => {
  it.each(['thor', 'THOR', '  thor  '])('default selection for partial query %j opens existing, never creates', query => {
    const files = [file('Protocols/Thorax.rp.json'), file('Protocols/Abdomen.rp.json')];
    const { modal, open, create } = editor(files);
    const items = modal.getSuggestions(query);
    modal.onChooseSuggestion(items[0]!);
    expect(open).toHaveBeenCalledExactlyOnceWith(files[0]);
    expect(create).not.toHaveBeenCalled();
    expect(items.map(item => item.kind)).toEqual(['existing', 'create']);
  });
  it('preserves all matching file identities/order and leaves create explicitly selectable last', () => {
    const files = [file('Protocols/Z/Thorax.rp.json'), file('Protocols/A/Thoracic.rp.json'), file('Protocols/Head.rp.json')];
    const { modal, open, create } = editor(files);
    const items = modal.getSuggestions('thor');
    expect(items).toEqual([
      { kind: 'existing', file: files[0], name: 'Thorax' },
      { kind: 'existing', file: files[1], name: 'Thoracic' },
      { kind: 'create', title: 'thor' },
    ]);
    expect(open).not.toHaveBeenCalled(); expect(create).not.toHaveBeenCalled();
    modal.onChooseSuggestion(items[2]!);
    expect(create).toHaveBeenCalledExactlyOnceWith('thor'); expect(open).not.toHaveBeenCalled();
    expect(files.map(f => f.path)).toEqual(['Protocols/Z/Thorax.rp.json', 'Protocols/A/Thoracic.rp.json', 'Protocols/Head.rp.json']);
  });
  it.each(['Thorax', 'THORAX', ' Thorax '])('exact name %j does not offer duplicate create', query => {
    const f = file('Protocols/Thorax.rp.json'); const { modal } = editor([f]);
    expect(modal.getSuggestions(query)).toEqual([{ kind: 'existing', file: f, name: 'Thorax' }]);
  });
  it.each(['', '   '])('empty query %j selects existing without creating an empty file', query => {
    const f = file('Protocols/Thorax.rp.json'); const { modal, open, create } = editor([f]);
    const items = modal.getSuggestions(query); expect(items).toEqual([{ kind: 'existing', file: f, name: 'Thorax' }]);
    modal.onChooseSuggestion(items[0]!); expect(open).toHaveBeenCalledExactlyOnceWith(f); expect(create).not.toHaveBeenCalled();
  });
  it('no matches leaves explicit trimmed create as the default selection', () => {
    const { modal, open, create } = editor([file('Protocols/Thorax.rp.json')]);
    const items = modal.getSuggestions('  New synthetic  ');
    expect(items).toEqual([{ kind: 'create', title: 'New synthetic' }]);
    modal.onChooseSuggestion(items[0]!); expect(create).toHaveBeenCalledExactlyOnceWith('New synthetic'); expect(open).not.toHaveBeenCalled();
  });
  it('empty corpus has no blank create; an explicit new name remains available', () => {
    const { modal } = editor([]);
    expect(modal.getSuggestions('')).toEqual([]);
    expect(modal.getSuggestions('   ')).toEqual([]);
    expect(modal.getSuggestions('Synthetic')).toEqual([{ kind: 'create', title: 'Synthetic' }]);
  });
  it('query changes do not leave stale create titles or stale matches', () => {
    const f = file('Protocols/Thorax.rp.json'); const { modal } = editor([f]);
    modal.getSuggestions('New'); modal.getSuggestions('thor');
    expect(modal.getSuggestions('Thorax')).toEqual([{ kind: 'existing', file: f, name: 'Thorax' }]);
    expect(modal.getSuggestions('Other')).toEqual([{ kind: 'create', title: 'Other' }]);
  });
  it.each(['en', 'ru'] as const)('create remains explicitly labelled with an explanatory hint in %s', lang => {
    const i18n = new I18nService(lang);
    const modal = new ProtocolEditorPickerModal({} as never, [], i18n.t.bind(i18n), vi.fn(), vi.fn());
    const row = new Row(); modal.renderSuggestion({ kind: 'create', title: 'Synthetic' }, row as unknown as HTMLElement);
    expect(row.children.map(child => child.text)).toEqual([
      i18n.t('protocolEditor.createProtocolSuggestion', { title: 'Synthetic' }), i18n.t('protocolEditor.createProtocolHint'),
    ]);
    expect(row.children[0]!.text).toContain('Synthetic');
  });
});

describe('ProtocolPickerSuggestModal — vault-relative secondary path', () => {
  it('renders identical names with distinct secondary paths even without library context', () => {
    const files = [file('Protocols/A/Synthetic.rp.json'), file('Protocols/B/Synthetic.rp.json')];
    const chosen = vi.fn(); const modal = new ProtocolPickerSuggestModal({} as never, files, chosen);
    const items = modal.getSuggestions('Synthetic');
    const rows = items.map(item => { const row = new Row(); modal.renderSuggestion(item, row as unknown as HTMLElement); return row; });
    expect(rows.map(row => row.children.map(child => [child.tag, child.text]))).toEqual([
      [['div', 'Synthetic'], ['small', files[0]!.path]], [['div', 'Synthetic'], ['small', files[1]!.path]],
    ]);
    modal.onChooseSuggestion(items[1]!); expect(chosen).toHaveBeenCalledExactlyOnceWith(items[1]);
    expect(items[1]!.file).toBe(files[1]);
  });
  it('keeps case-insensitive name-only filtering and original order, with no create action', () => {
    const files = [file('Protocols/Z/Thorax.rp.json'), file('Protocols/A/Thoracic.rp.json'), file('Protocols/ThoraxFolder/Head.rp.json')];
    const modal = new ProtocolPickerSuggestModal({} as never, files, vi.fn());
    expect(modal.getSuggestions('THOR').map(item => item.file)).toEqual(files.slice(0, 2));
    expect(modal.getSuggestions('').map(item => item.file)).toEqual(files);
    expect(modal.getSuggestions('missing')).toEqual([]);
    expect(modal.getSuggestions('ThoraxFolder')).toEqual([]); // path display does not broaden matching
  });
  it.each(['launch', 'editor'] as const)('%s picker keeps the managed badge and original file identity', kind => {
    const f = file('Protocols/library/synthetic-package/1.0.0/Synthetic.rp.json');
    const context = libraryContext(f); const before = structuredClone(context);
    const chosen = vi.fn(); const create = vi.fn(); const row = new Row();
    if (kind === 'launch') {
      const modal = new ProtocolPickerSuggestModal({} as never, [f], chosen, context, t);
      const item = modal.getSuggestions('Synthetic')[0]!;
      modal.renderSuggestion(item, row as unknown as HTMLElement); modal.onChooseSuggestion(item);
      expect(chosen).toHaveBeenCalledExactlyOnceWith(item); expect(item.file).toBe(f);
    } else {
      const modal = new ProtocolEditorPickerModal({} as never, [f], t, chosen, create, context);
      const item = modal.getSuggestions('Synthetic')[0]!;
      modal.renderSuggestion(item, row as unknown as HTMLElement); modal.onChooseSuggestion(item);
      expect(chosen).toHaveBeenCalledExactlyOnceWith(f); expect(create).not.toHaveBeenCalled();
    }
    expect(row.children.find(child => child.tag === 'small')?.text).toBe(f.path);
    expect(row.children.find(child => child.cls === 'radi-library-managed-badge')?.text).toBe('Library · synthetic-package @ 1.0.0');
    expect(context).toEqual(before);
  });
  it('local protocols do not gain a managed badge', () => {
    const f = file('Protocols/Local.rp.json'); const modal = new ProtocolPickerSuggestModal({} as never, [f], vi.fn(), libraryContext(file('Protocols/library/p/1/Synthetic.rp.json')), t);
    const row = new Row(); modal.renderSuggestion(modal.getSuggestions('')[0]!, row as unknown as HTMLElement);
    expect(row.children.some(child => child.cls === 'radi-library-managed-badge')).toBe(false);
  });
});
