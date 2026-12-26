import { afterEach, describe, expect, it } from 'vitest';
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { join } from 'node:path';
import { builtFixture, cleanupNoticesFixtures, fixture, noticesFixtureEnv } from './helpers/third-party-notices-fixture';

afterEach(cleanupNoticesFixtures, 30_000);

describe('PF-11 third-party notices in real generated assets', () => {
  it('retains the original bundled license terms in the actual minified main.js', () => {
    const f = fixture();
    const result = f.run('esbuild.config.mjs', ['production']);
    expect(result.status, result.output).toBe(0);
    const bundle = f.read('main.js');
    const syntax = f.run('--check', ['main.js']);
    expect(syntax.status, syntax.output).toBe(0);
    for (const notice of [
      'Copyright (c) 2012-2014 Chris Pettitt',
      'Copyright (c) 2014, Chris Pettitt',
      'Neither the name of the copyright holder nor the names of its contributors',
      'Copyright OpenJS Foundation and other contributors',
      'DocumentCloud and Investigative Reporters & Editors',
      'Copyright (c) 2016 Christian Speckner',
      'Copyright (c) Microsoft Corporation.',
      'Permission to use, copy, modify, and/or distribute this software',
    ]) expect(bundle.includes(notice), `Missing original notice: ${notice}`).toBe(true);
  }, 20_000);

  it('passes the standalone gate and reproduces both document and minified artifact byte-for-byte', () => {
    const f = builtFixture();
    expect(f.run('scripts/check-third-party-notices.mjs').status).toBe(0);
    const document = f.read('THIRD-PARTY-NOTICES.md');
    const bundle = f.read('main.js');
    const report = f.read('.bundle-notices.json');
    expect(f.run('scripts/check-third-party-notices.mjs', ['--write']).status).toBe(0);
    expect(f.read('THIRD-PARTY-NOTICES.md')).toBe(document);
    expect(f.run('esbuild.config.mjs', ['production']).status).toBe(0);
    expect(f.read('main.js') === bundle).toBe(true);
    expect(f.read('.bundle-notices.json') === report).toBe(true);
  }, 20_000);

  it('preserves notices and validates output in the actual development watch build', async () => {
    const f = fixture();
    const child = spawn(process.execPath, ['esbuild.config.mjs'], { cwd: f.cwd, env: noticesFixtureEnv, stdio: 'pipe' });
    let output = '';
    child.stdout.on('data', chunk => { output += String(chunk); });
    child.stderr.on('data', chunk => { output += String(chunk); });
    const exited = once(child, 'exit');
    try {
      for (let attempt = 0; attempt < 100 && !existsSync(join(f.cwd, '.bundle-notices.json')) && child.exitCode === null; attempt++) await wait(50);
      expect(existsSync(join(f.cwd, '.bundle-notices.json')), output).toBe(true);
      const checked = f.run('scripts/check-third-party-notices.mjs');
      expect(checked.status, checked.output).toBe(0);
      expect(f.read('main.js').includes('sourceMappingURL=data:')).toBe(true);
    } finally {
      child.kill('SIGTERM');
      await exited;
    }
  }, 20_000);
});
