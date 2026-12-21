import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

import { TFile } from 'obsidian';
import RadiProtocolPlugin from '../main';
import { RunnerSessionView } from '../views/runner-session-view';

const mainSrc = fs.readFileSync(path.resolve(__dirname, '../main.ts'), 'utf8');
const viewSrc = fs.readFileSync(path.resolve(__dirname, '../views/runner-session-view.ts'), 'utf8');

function makePluginHarness() {
  const revealed: unknown[] = [];
  const workspace = {
    revealLeaf: vi.fn(async (leaf: unknown) => {
      revealed.push(leaf);
    }),
  };
  const plugin = Object.create(RadiProtocolPlugin.prototype) as any;
  plugin.app = { workspace };
  plugin.runnerLeavesByNote = new Map();
  return { plugin, workspace, revealed };
}

function makeRunnerView(plugin: unknown, notePath: string): RunnerSessionView {
  const view = new RunnerSessionView({} as never, plugin as never);
  (view as unknown as { launchContext: unknown }).launchContext = {
    protocolPath: 'Protocols/chest.rp.json',
    targetNote: new (TFile as any)(notePath),
  };
  return view;
}

describe('runner session note-binding registry', () => {
  it('does not reveal when no runner is bound to the active note', async () => {
    const { plugin, workspace } = makePluginHarness();

    await plugin.revealRunnerForNote(new (TFile as any)('notes/unbound.md'));

    expect(workspace.revealLeaf).not.toHaveBeenCalled();
  });

  it('reveals the bound runner leaf when its note becomes active', async () => {
    const { plugin, workspace } = makePluginHarness();
    const leaf = { view: makeRunnerView(plugin, 'notes/report.md') } as never;
    plugin.runnerLeavesByNote.set('notes/report.md', leaf);

    await plugin.revealRunnerForNote(new (TFile as any)('notes/report.md'));

    expect(workspace.revealLeaf).toHaveBeenCalledTimes(1);
    expect(workspace.revealLeaf).toHaveBeenCalledWith(leaf);
  });

  it('repairs a stale registry entry whose leaf no longer hosts a runner view', async () => {
    const { plugin, workspace } = makePluginHarness();
    plugin.runnerLeavesByNote.set('notes/report.md', { view: {} } as never);

    await plugin.revealRunnerForNote(new (TFile as any)('notes/report.md'));

    expect(workspace.revealLeaf).not.toHaveBeenCalled();
    expect(plugin.runnerLeavesByNote.has('notes/report.md')).toBe(false);
  });

  it('rekeys the bound runner when its note is renamed', () => {
    const { plugin } = makePluginHarness();
    const leaf = { view: makeRunnerView(plugin, 'notes/old.md') } as never;
    plugin.runnerLeavesByNote.set('notes/old.md', leaf);

    const renamed = new (TFile as any)('notes/new.md');
    plugin.rekeyRunnerForRename(renamed, 'notes/old.md');

    expect(plugin.runnerLeavesByNote.has('notes/old.md')).toBe(false);
    expect(plugin.runnerLeavesByNote.get('notes/new.md')).toBe(leaf);
  });

  it('ignores renames of notes without bound runners', () => {
    const { plugin } = makePluginHarness();
    const renamed = new (TFile as any)('notes/new.md');

    plugin.rekeyRunnerForRename(renamed, 'notes/unbound.md');

    expect(plugin.runnerLeavesByNote.size).toBe(0);
  });
});

describe('note-binding registry wiring guards', () => {
  it('dedupes relaunches through the registry before creating a leaf', () => {
    expect(mainSrc).toContain('this.runnerLeavesByNote.get(options.targetNote.path)');
    expect(mainSrc).toContain('this.revealRunnerForNote(options.targetNote, true)');
  });

  it('switches runners on file-open and re-keys on rename, both via registerEvent', () => {
    expect(mainSrc).toContain("this.app.workspace.on('file-open', (file) => {");
    expect(mainSrc).toContain('this.revealRunnerForNote(file)');
    expect(mainSrc).toContain("this.registerEvent(this.app.vault.on('rename', (file, oldPath) => {");
    expect(mainSrc).toContain('this.rekeyRunnerForRename(file, oldPath)');
  });

  it('frees the note slot when the runner view closes', () => {
    expect(viewSrc).toContain('this.plugin.unregisterRunnerLeaf');
  });

  it('still clears the registry and detaches transient leaves on unload', () => {
    expect(mainSrc).toContain('this.runnerLeavesByNote.clear()');
    expect(mainSrc).toContain('this.app.workspace.detachLeavesOfType(RUNNER_SESSION_VIEW_TYPE)');
  });
});
