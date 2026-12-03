import { afterEach, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const roots: string[] = [];
const scripts = {
  metadata: resolve('scripts/check-plugin-metadata.mjs'),
  bump: resolve('version-bump.mjs'),
};

function fixture() {
  const scratch = process.env.TMPDIR ?? join(homedir(), '.hermes/cache/scratch');
  mkdirSync(scratch, { recursive: true });
  const cwd = mkdtempSync(join(scratch, 'pf10-metadata-'));
  roots.push(cwd);
  const manifest: Record<string, unknown> = {
    id: 'radiprotocol', name: 'Protocol Former', version: '3.7.2', minAppVersion: '1.7.4',
    description: 'Guided structured radiology protocol runner for radiologists.',
    author: 'shulgarv', authorUrl: 'https://github.com/shulgarv', isDesktopOnly: true,
  };
  const versions: Record<string, string> = JSON.parse(readFileSync('scripts/published-version-history.json', 'utf8'));
  const pkg = { version: '3.7.2' };
  const lock = { version: '3.7.2', packages: { '': { version: '3.7.2' } } };
  const write = (file: string, value: unknown) => writeFileSync(join(cwd, file), JSON.stringify(value));
  write('manifest.json', manifest);
  write('versions.json', versions);
  write('package.json', pkg);
  write('package-lock.json', lock);
  const read = (file: string) => JSON.parse(readFileSync(join(cwd, file), 'utf8'));
  const bytes = () => ['manifest.json', 'versions.json', 'package.json', 'package-lock.json'].map(file => readFileSync(join(cwd, file), 'utf8'));
  const run = (script: keyof typeof scripts, args: string[] = [], target?: string) => {
    const env: NodeJS.ProcessEnv = { ...process.env, OBSIDIAN_DEV_VAULT_COPY: '0', PROTOCOL_FORMER_TEST_PROTOCOL_PATH: '' };
    delete env.npm_package_version;
    if (target !== undefined) env.npm_package_version = target;
    const result = spawnSync(process.execPath, [scripts[script], ...args], { cwd, env, encoding: 'utf8' });
    return { status: result.status, output: result.stdout + result.stderr };
  };
  return { cwd, manifest, versions, pkg, lock, write, read, bytes, run };
}

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

describe('PF-10 metadata gates (real CLI, synthetic fixture)', () => {
  it('accepts only the documented source transition, reports it, and does not write', () => {
    const f = fixture();
    const before = f.bytes();
    const result = f.run('metadata');
    expect(result.status, result.output).toBe(0);
    expect(result.output).toContain('unreleased');
    expect(f.bytes()).toEqual(before);
  });

  it('rejects the source transition in strict publication mode without writing', () => {
    const f = fixture();
    const before = f.bytes();
    const result = f.run('metadata', ['--release']);
    expect(result.status).toBe(1);
    expect(result.output).toContain('versions.json');
    expect(f.bytes()).toEqual(before);
  });

  it('accepts a future version with the new minimum after the actual version-bump script', () => {
    const f = fixture();
    expect(f.run('bump', [], '3.7.3').status).toBe(0);
    f.write('package.json', { version: '3.7.3' });
    f.write('package-lock.json', { version: '3.7.3', packages: { '': { version: '3.7.3' } } });
    const before = f.bytes();
    const result = f.run('metadata', ['--release']);
    expect(result.status, result.output).toBe(0);
    expect(f.bytes()).toEqual(before);
  });

  it.each([
    ['id', 'protocol-former', 'id'],
    ['isDesktopOnly', false, 'isDesktopOnly'],
    ['name', '', 'name'],
    ['author', '', 'author'],
    ['description', 'No terminal punctuation', 'description'],
    ['authorUrl', 'http://github.com/shulgarv', 'authorUrl'],
    ['fundingUrl', '', 'fundingUrl'],
    ['fundingUrl', 'javascript:alert(1)', 'fundingUrl'],
    ['fundingUrl', 'https://user:pass@example.com', 'fundingUrl'],
    ['version', 'v3.7.2', 'version'],
    ['minAppVersion', '1.6.6', 'minAppVersion'],
    ['minAppVersion', '1.7.2', 'minAppVersion'],
    ['minAppVersion', '1.7.4-beta.1', 'minAppVersion'],
  ])('rejects invalid manifest %s=%s', (key, value, message) => {
    const f = fixture();
    f.manifest[key] = value;
    f.write('manifest.json', f.manifest);
    const result = f.run('metadata');
    expect(result.status).toBe(1);
    expect(result.output).toContain(message);
  });

  it('accepts a nonempty safe funding-page URL without requiring one', () => {
    const f = fixture();
    f.manifest.fundingUrl = 'https://example.com/support';
    f.write('manifest.json', f.manifest);
    expect(f.run('metadata').status).toBe(0);
  });

  it.each(['package.json', 'package-lock.json'])('rejects mismatched %s version surfaces', file => {
    const f = fixture();
    f.write(file, file === 'package.json' ? { version: '3.7.3' } : { version: '3.7.2', packages: { '': { version: '3.7.3' } } });
    const result = f.run('metadata');
    expect(result.status).toBe(1);
    expect(result.output).toContain(file);
  });

  it.each(['1.6.6', undefined])('does not broadly waive a changed/missing historical mapping %s', value => {
    const f = fixture();
    if (value === undefined) delete f.versions['3.7.2'];
    else f.versions['3.7.2'] = value;
    f.write('versions.json', f.versions);
    const result = f.run('metadata');
    expect(result.status).toBe(1);
    expect(result.output).toContain('versions.json');
  });

  it('rejects a future version mismatch even in source mode', () => {
    const f = fixture();
    f.manifest.version = '3.7.3';
    f.write('manifest.json', f.manifest);
    f.write('package.json', { version: '3.7.3' });
    f.write('package-lock.json', { version: '3.7.3', packages: { '': { version: '3.7.3' } } });
    f.write('versions.json', { ...f.versions, '3.7.3': '1.5.7' });
    const result = f.run('metadata');
    expect(result.status).toBe(1);
    expect(result.output).toContain('versions.json');
  });

  it('does not make the baseline publishable by rewriting its historical minimum', () => {
    const f = fixture();
    f.versions['3.7.2'] = '1.7.4';
    f.write('versions.json', f.versions);
    for (const args of [[], ['--release']]) {
      const result = f.run('metadata', args);
      expect(result.status).toBe(1);
      expect(result.output).toContain('historical');
    }
  });

  it.each(['change', 'delete'])('rejects %s of an older published entry in source and strict future-release mode', action => {
    const f = fixture();
    if (action === 'change') f.versions['1.0.0'] = '1.7.4';
    else delete f.versions['1.0.0'];
    f.write('versions.json', f.versions);
    const source = f.run('metadata');
    expect(source.status).toBe(1);
    expect(source.output).toContain('historical');
    f.manifest.version = '3.7.3';
    f.write('manifest.json', f.manifest);
    f.write('package.json', { version: '3.7.3' });
    f.write('package-lock.json', { version: '3.7.3', packages: { '': { version: '3.7.3' } } });
    f.write('versions.json', { ...f.versions, '3.7.3': '1.7.4' });
    const strict = f.run('metadata', ['--release']);
    expect(strict.status).toBe(1);
    expect(strict.output).toContain('historical');
  });

  it('wires source validation into consistency and strict validation before tag publication', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg.scripts['check:metadata:release']).toBe('node scripts/check-plugin-metadata.mjs --release');
    const consistency = readFileSync('scripts/check-consistency.mjs', 'utf8');
    expect(consistency).toContain('validatePluginMetadata({ pkg, manifest, lock, versions })');
    const workflow = readFileSync('.github/workflows/release.yml', 'utf8');
    const strict = workflow.indexOf('run: npm run check:metadata:release');
    const checks = workflow.indexOf('run: npm run check:release');
    const publish = workflow.indexOf('uses: softprops/action-gh-release@');
    expect(strict).toBeGreaterThan(-1);
    expect(checks).toBeGreaterThan(strict);
    expect(publish).toBeGreaterThan(checks);
  });

  it('fails closed on unknown CLI options', () => {
    const result = fixture().run('metadata', ['--relase']);
    expect(result.status).toBe(1);
    expect(result.output).toContain('Unknown');
  });
});

describe('PF-10 version-bump (actual script, isolated filesystem)', () => {
  it.each(['3.7.3', '3.7.3-beta.1'])('carries the new minimum to %s without modifying history', version => {
    const f = fixture();
    const result = f.run('bump', [], version);
    expect(result.status, result.output).toBe(0);
    expect(f.read('manifest.json')).toEqual({ ...f.manifest, version });
    expect(f.read('versions.json')).toEqual({ ...f.versions, [version]: '1.7.4' });
    expect(f.read('package.json')).toEqual(f.pkg);
    expect(f.read('package-lock.json')).toEqual(f.lock);
  });

  it.each([undefined, '', 'undefined', 'v3.7.3', '3.7', '03.7.3', '3.7.3-beta.01', '3.7.3\n'])('rejects invalid target %s before either write', target => {
    const f = fixture();
    const before = f.bytes();
    const result = f.run('bump', [], target);
    expect(result.status).toBe(1);
    expect(result.output).toContain('target version');
    expect(f.bytes()).toEqual(before);
  });

  it('refuses to rewrite the old published minimum for the same version', () => {
    const f = fixture();
    const before = f.bytes();
    const result = f.run('bump', [], '3.7.2');
    expect(result.status).toBe(1);
    expect(result.output).toContain('historical');
    expect(f.bytes()).toEqual(before);
  });

  it('allows idempotent invocation with an identical recorded minimum', () => {
    const f = fixture();
    f.versions['3.7.3'] = '1.7.4';
    f.write('versions.json', f.versions);
    expect(f.run('bump', [], '3.7.3').status).toBe(0);
    expect(f.read('versions.json')).toEqual(f.versions);
  });

  it('refuses malformed historical state before bumping even an unrelated new target', () => {
    const f = fixture();
    delete f.versions['1.0.0'];
    f.write('versions.json', f.versions);
    const before = f.bytes();
    const result = f.run('bump', [], '3.7.3');
    expect(result.status).toBe(1);
    expect(result.output).toContain('historical');
    expect(f.bytes()).toEqual(before);
  });

  it.each(['broken JSON', '[]', '{"3.7.2":"invalid"}'])('reads and validates history before writing manifest: %s', invalid => {
    const f = fixture();
    // Write literal malformed or structurally invalid input, not a JSON string wrapper.
    writeFileSync(join(f.cwd, 'versions.json'), invalid);
    const before = f.bytes();
    expect(f.run('bump', [], '3.7.3').status).toBe(1);
    expect(f.bytes()).toEqual(before);
  });

  it('validates the manifest minimum before writing', () => {
    const f = fixture();
    f.manifest.minAppVersion = '';
    f.write('manifest.json', f.manifest);
    const before = f.bytes();
    expect(f.run('bump', [], '3.7.3').status).toBe(1);
    expect(f.bytes()).toEqual(before);
  });
});
