import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect } from 'vitest';

const roots: string[] = [];
export const noticesFixtureEnv = { ...process.env, OBSIDIAN_DEV_VAULT_COPY: '0', PROTOCOL_FORMER_TEST_PROTOCOL_PATH: '' };

export async function cleanupNoticesFixtures(): Promise<void> {
  await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true })));
}

export function fixture() {
  const scratch = process.env.TMPDIR ?? join(homedir(), '.hermes/cache/scratch');
  mkdirSync(scratch, { recursive: true });
  const cwd = mkdtempSync(join(scratch, 'pf11-notices-'));
  roots.push(cwd);
  for (const file of ['esbuild.config.mjs', 'scripts', 'src', 'package.json', 'package-lock.json', 'THIRD-PARTY-NOTICES.md']) {
    if (existsSync(file)) cpSync(file, join(cwd, file), { recursive: true });
  }
  mkdirSync(join(cwd, 'node_modules'));
  // Copy runtime packages so esbuild resolves local inputs; fixture mutations must not touch the checkout.
  for (const name of ['async-mutex', 'dagre', 'graphlib', 'lodash', 'tslib']) {
    cpSync(join('node_modules', name), join(cwd, 'node_modules', name), { recursive: true });
  }
  for (const name of ['esbuild', 'builtin-modules']) {
    symlinkSync(resolve('node_modules', name), join(cwd, 'node_modules', name), 'dir');
  }
  const run = (script: string, args: string[] = []) => {
    const result = spawnSync(process.execPath, [script, ...args], { cwd, env: noticesFixtureEnv, encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  };
  return {
    cwd, run,
    read: (file: string) => readFileSync(join(cwd, file), 'utf8'),
    write: (file: string, value: string) => writeFileSync(join(cwd, file), value),
  };
}

export function builtFixture() {
  const f = fixture();
  const result = f.run('esbuild.config.mjs', ['production']);
  expect(result.status, result.output).toBe(0);
  return f;
}
