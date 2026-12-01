import { afterEach, describe, expect, it } from 'vitest';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { once } from 'node:events';
import { setTimeout as wait } from 'node:timers/promises';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const roots: string[] = [];
const env = { ...process.env, OBSIDIAN_DEV_VAULT_COPY: '0', PROTOCOL_FORMER_TEST_PROTOCOL_PATH: '' };

function fixture() {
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
    const result = spawnSync(process.execPath, [script, ...args], { cwd, env, encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  };
  return {
    cwd, run,
    read: (file: string) => readFileSync(join(cwd, file), 'utf8'),
    write: (file: string, value: string) => writeFileSync(join(cwd, file), value),
  };
}

function builtFixture() {
  const f = fixture();
  const result = f.run('esbuild.config.mjs', ['production']);
  expect(result.status, result.output).toBe(0);
  return f;
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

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
    const child = spawn(process.execPath, ['esbuild.config.mjs'], { cwd: f.cwd, env, stdio: 'pipe' });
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

  it.each(['removed', 'partial', 'body-change'])('rejects %s notices or artifact tampering without rewriting files', action => {
    const f = builtFixture();
    const original = f.read('main.js');
    const changed = action === 'removed' ? original.slice(original.indexOf('*/') + 2)
      : action === 'partial' ? original.replace('All rights reserved.', '') : original + '\n// synthetic change\n';
    f.write('main.js', changed);
    const report = f.read('.bundle-notices.json');
    const result = f.run('scripts/check-third-party-notices.mjs');
    expect(result.status, result.output).toBe(1);
    expect(f.read('main.js') === changed).toBe(true);
    expect(f.read('.bundle-notices.json') === report).toBe(true);
  }, 20_000);

  it.each(['THIRD-PARTY-NOTICES.md', '.bundle-notices.json', 'main.js'])('fails closed on missing %s', file => {
    const f = builtFixture();
    rmSync(join(f.cwd, file));
    expect(f.run('scripts/check-third-party-notices.mjs').status).toBe(1);
  }, 20_000);

  it('rejects a stale readable copy before building, instead of silently regenerating it', () => {
    const f = fixture();
    f.write('THIRD-PARTY-NOTICES.md', 'synthetic outdated copy\n');
    const result = f.run('esbuild.config.mjs', ['production']);
    expect(result.status, result.output).toBe(1);
    expect(existsSync(join(f.cwd, 'main.js'))).toBe(false);
    expect(f.read('THIRD-PARTY-NOTICES.md')).toBe('synthetic outdated copy\n');
  });

  it.each(['unknown', 'nested', 'scoped', 'missing', 'unsafe', 'no-inputs'])('rejects %s bundled input inventory', action => {
    const f = builtFixture();
    const report = JSON.parse(f.read('.bundle-notices.json'));
    const inputs = report.metafile.outputs['main.js'].inputs;
    if (action === 'missing') {
      for (const key of Object.keys(inputs)) if (key.startsWith('node_modules/dagre/')) delete inputs[key];
    } else if (action === 'no-inputs') report.metafile.outputs['main.js'].inputs = {};
    else inputs[action === 'nested' ? 'node_modules/dagre/node_modules/lodash/index.js'
      : action === 'scoped' ? 'node_modules/@synthetic/runtime/index.js'
      : action === 'unsafe' ? '../node_modules/unknown/index.js' : 'node_modules/unknown/index.js'] = { bytesInOutput: 1 };
    f.write('.bundle-notices.json', JSON.stringify(report));
    expect(f.run('scripts/check-third-party-notices.mjs').status).toBe(1);
  }, 20_000);

  it.each(['version', 'license', 'lock', 'text', 'header'])('rejects unreviewed %s drift even when generating notices', action => {
    const f = fixture();
    if (action === 'text' || action === 'header') {
      const file = action === 'text' ? 'node_modules/tslib/LICENSE.txt' : 'node_modules/graphlib/index.js';
      f.write(file, f.read(file) + '\nsynthetic unreviewed change');
    } else {
      const file = action === 'lock' ? 'package-lock.json' : 'node_modules/dagre/package.json';
      const data = JSON.parse(f.read(file));
      if (action === 'lock') data.packages['node_modules/dagre'].version = '0.0.0';
      else data[action] = 'unreviewed';
      f.write(file, JSON.stringify(data));
    }
    const before = f.read('THIRD-PARTY-NOTICES.md');
    const result = f.run('scripts/check-third-party-notices.mjs', ['--write']);
    expect(result.status, result.output).toBe(1);
    expect(f.read('THIRD-PARTY-NOTICES.md')).toBe(before);
  });

  it('blocks an actual build with an unknown runtime package before post-build assets run', () => {
    const f = fixture();
    mkdirSync(join(f.cwd, 'node_modules/unknown'));
    f.write('node_modules/unknown/package.json', '{"name":"unknown","version":"1.0.0","main":"index.js"}');
    f.write('node_modules/unknown/index.js', 'console.log("synthetic runtime side effect");');
    f.write('src/main.ts', 'import "unknown";\n' + f.read('src/main.ts'));
    const result = f.run('esbuild.config.mjs', ['production']);
    expect(result.status, result.output).toBe(1);
    expect(result.output).toContain('Unreviewed bundled package set');
    expect(existsSync(join(f.cwd, '.bundle-notices.json'))).toBe(false);
    expect(existsSync(join(f.cwd, 'styles.css'))).toBe(false);
  }, 20_000);

  it.each(['version', 'license-text', 'banner'])('revalidates %s drift against startup-cached notices before reporting watch output', action => {
    const f = builtFixture();
    const before = f.read('.bundle-notices.json');
    const mutation = action === 'version'
      ? `const pkg = JSON.parse(readFileSync('node_modules/dagre/package.json', 'utf8')); pkg.version = '0.0.0'; writeFileSync('node_modules/dagre/package.json', JSON.stringify(pkg));`
      : action === 'license-text'
        ? `writeFileSync('node_modules/tslib/LICENSE.txt', 'synthetic changed license');`
        : `const registry = JSON.parse(readFileSync('scripts/third-party-notices.json', 'utf8')); registry.packages[0].provenance = 'Synthetic updated provenance'; writeFileSync('scripts/third-party-notices.json', JSON.stringify(registry)); generateReadableNotices();`;
    const result = f.run('--input-type=module', ['-e', `
      import { loadNotices, recordBundleNotices, generateReadableNotices } from './scripts/third-party-notices.mjs';
      import { readFileSync, writeFileSync } from 'node:fs';
      const startup = loadNotices();
      const report = JSON.parse(readFileSync('.bundle-notices.json', 'utf8'));
      ${mutation}
      recordBundleNotices(report.metafile, startup);
    `]);
    expect(result.status, result.output).toBe(1);
    expect(result.output).toContain(action === 'banner' ? 'Notices changed during build/watch' : 'Unreviewed');
    expect(f.read('.bundle-notices.json') === before).toBe(true);
  }, 20_000);

  it('rejects misspelled options and wires the artifact gate into the existing release check', () => {
    const f = fixture();
    expect(f.run('scripts/check-third-party-notices.mjs', ['--wrtie']).status).toBe(1);
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg.scripts['check:release']).toContain('npm run check:notices');
    expect(pkg.scripts['check:notices']).toBe('node scripts/check-third-party-notices.mjs');
  });
});
