import { afterEach, describe, expect, it, vi } from 'vitest';
import RadiProtocolPlugin from '../main';
import { DEFAULT_SETTINGS } from '../settings';
import { LibraryService } from '../library/library-service';
import { LibraryInstaller } from '../library/library-installer';
import { WriteMutex } from '../utils/write-mutex';

const failure = vi.hoisted(() => ({ construct: false }));
vi.mock('../library/library-service', async importOriginal => {
  const actual = await importOriginal<typeof import('../library/library-service')>();
  return {
    ...actual,
    LibraryService: class extends actual.LibraryService {
      constructor(...args: ConstructorParameters<typeof actual.LibraryService>) {
        if (failure.construct) throw new Error('synthetic constructor failure');
        super(...args);
      }
    },
  };
});

afterEach(() => { failure.construct = false; vi.restoreAllMocks(); });

function harness() {
  const plugin = Object.create(RadiProtocolPlugin.prototype) as RadiProtocolPlugin;
  const io = vi.fn(() => { throw new Error('rebuild must not perform IO'); });
  plugin.app = { vault: { adapter: { read: io, write: io, remove: io, list: io, exists: io } } } as never;
  plugin.settings = { ...DEFAULT_SETTINGS, protocolFolderPath: ' /New/CT/ ', snippetFolderPath: 'New\\Snippets/' };
  plugin.i18n = { t: (key: string) => key } as never;
  Object.assign(plugin, { settingsWriteMutex: new WriteMutex(), applyTextExpansionSettings: () => {} });
  const identities = plugin as unknown as { registryClient: unknown; libraryService: unknown };
  identities.registryClient = { oldClient: true };
  identities.libraryService = { oldService: true };
  return { plugin, identities, io };
}

describe('PF-07 actual library rebuild', () => {
  it('never exposes proposed roots to a concurrent registry rebuild when storage persistence fails', async () => {
    const { plugin } = harness();
    let reject!: (reason: Error) => void;
    const snapshots: Array<{ protocolFolderPath: string }> = [];
    const saveData = vi.fn(async (data: typeof plugin.settings) => {
      snapshots.push({ ...data });
      if (snapshots.length === 1) await new Promise<void>((_resolve, r) => { reject = r; });
    });
    Object.assign(plugin, { saveData });
    const previous = plugin.settings.protocolFolderPath;
    const apply = plugin.saveStoragePaths({ protocolFolderPath: 'Proposed', snippetFolderPath: 'ProposedSnippets' });
    const rejected = expect(apply).rejects.toThrow('synthetic save failure');
    await vi.waitFor(() => expect(saveData).toHaveBeenCalledTimes(1));
    expect(plugin.settings.protocolFolderPath).toBe(previous);
    plugin.settings.libraryRegistryUrl = 'https://example.com';
    const registry = plugin.saveSettings().then(() => plugin.rebuildLibraryServices());
    reject(new Error('synthetic save failure'));
    await rejected;
    await registry;
    const service = plugin.libraryService as unknown as { settings: { protocolFolderPath: string } };
    expect(plugin.settings.protocolFolderPath).toBe(previous);
    expect(service.settings.protocolFolderPath).toBe('New/CT');
    expect(snapshots.map(s => s.protocolFolderPath)).toEqual(['Proposed', previous]);
  });

  it('serializes ordinary settings saves after confirmed storage roots and keeps unrelated edits', async () => {
    const { plugin } = harness();
    let resolve!: () => void;
    const snapshots: Array<typeof plugin.settings> = [];
    const saveData = vi.fn(async (data: typeof plugin.settings) => {
      snapshots.push({ ...data });
      if (snapshots.length === 1) await new Promise<void>(r => { resolve = r; });
    });
    Object.assign(plugin, { saveData });
    const apply = plugin.saveStoragePaths({ protocolFolderPath: 'Confirmed', snippetFolderPath: 'ConfirmedSnippets' });
    await vi.waitFor(() => expect(saveData).toHaveBeenCalledTimes(1));
    plugin.settings.showRunnerKeyHints = true;
    const other = plugin.saveSettings();
    expect(saveData).toHaveBeenCalledTimes(1);
    resolve();
    await Promise.all([apply, other]);
    expect(snapshots.map(s => s.protocolFolderPath)).toEqual(['Confirmed', 'Confirmed']);
    expect(snapshots[1]!.showRunnerKeyHints).toBe(true);
    expect(plugin.settings.protocolFolderPath).toBe('Confirmed');
  });

  it('publishes the new service/client together with the completed normalized pair, without recovery or IO', async () => {
    const { plugin, identities, io } = harness();
    const recover = vi.spyOn(LibraryInstaller.prototype, 'recoverInterrupted');
    const old = { ...identities };
    await plugin.rebuildLibraryServices();
    expect(identities.registryClient).not.toBe(old.registryClient);
    expect(plugin.libraryService).not.toBe(old.libraryService);
    expect(plugin.libraryService).toBeInstanceOf(LibraryService);
    const service = plugin.libraryService as unknown as { settings: unknown; registryClient: unknown };
    expect(service.settings).toEqual({ protocolFolderPath: 'New/CT', snippetFolderPath: 'New/Snippets' });
    expect(service.registryClient).toBe(identities.registryClient);
    expect(recover).not.toHaveBeenCalled();
    expect(io).not.toHaveBeenCalled();
  });

  it('leaves both old identities intact if service construction fails', async () => {
    const { plugin, identities, io } = harness();
    const oldClient = identities.registryClient;
    const oldService = identities.libraryService;
    failure.construct = true;
    await expect(plugin.rebuildLibraryServices()).rejects.toThrow('synthetic constructor failure');
    expect(identities.registryClient).toBe(oldClient);
    expect(identities.libraryService).toBe(oldService);
    expect(io).not.toHaveBeenCalled();
  });
});
