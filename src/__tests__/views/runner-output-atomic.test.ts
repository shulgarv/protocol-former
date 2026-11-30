import { describe, expect, it } from 'vitest';
import { RunnerOutput } from '../../runner/runner-output';

describe('atomic runner output', () => {
  it('appends to the latest contents inside process, not an earlier read', async () => {
    let note = 'old';
    const output = new RunnerOutput({
      withLock: async operation => operation(),
      read: async () => 'old',
      process: async (transform: (content: string) => string) => { note = transform('concurrent edit'); },
      separator: () => '\n', isCurrent: () => true,
    });
    output.accept({ text: '\nFinding', hasSyntheticLeadingSeparator: true });
    await output.flush();
    expect(note).toBe('concurrent edit\nFinding');
  });

  it('never reapplies a possibly committed append after a later edit', async () => {
    let note = 'seed';
    const output = new RunnerOutput({
      withLock: async operation => operation(), read: async () => note,
      process: async (transform: (content: string) => string) => {
        note = transform(note); throw new Error('late failure');
      },
      separator: () => '\n', isCurrent: () => true,
    });
    output.accept({ text: '\nFinding', hasSyntheticLeadingSeparator: true });
    await expect(output.flush()).rejects.toThrow();
    note += '\nmanual';
    await expect(output.flush()).rejects.toThrow();
    expect(note).toBe('seed\nFinding\nmanual');
    expect(output.isBlocked()).toBe(true);
  });
});
