import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const env = { ...process.env, OBSIDIAN_DEV_VAULT_COPY: '0', PROTOCOL_FORMER_TEST_PROTOCOL_PATH: '' };
const roots: string[] = [];
const checklist = 'RELEASE_READINESS.md';
const files = ['package.json', 'package-lock.json', 'manifest.json', 'versions.json', 'README.md', 'README.ru.md',
  'LICENSE', 'THIRD-PARTY-NOTICES.md', '.github/workflows/release.yml', checklist];
let built: string;

function temp() {
  const scratch = process.env.TMPDIR ?? join(homedir(), '.hermes/cache/scratch');
  mkdirSync(scratch, { recursive: true });
  const root = mkdtempSync(join(scratch, 'release-readiness-'));
  roots.push(root);
  return root;
}

function copy(from: string, to: string) {
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to, { recursive: true });
}

function run(cwd: string, script: string, args: string[] = []) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd, env, encoding: 'utf8' });
  return { status: result.status, output: result.stdout + result.stderr };
}

beforeAll(() => {
  built = temp();
  for (const file of [...files, 'scripts', 'src', 'esbuild.config.mjs']) {
    if (existsSync(file)) copy(file, join(built, file));
  }
  mkdirSync(join(built, 'node_modules'));
  for (const name of ['async-mutex', 'dagre', 'graphlib', 'lodash', 'tslib']) {
    copy(join('node_modules', name), join(built, 'node_modules', name));
  }
  for (const name of ['esbuild', 'builtin-modules']) {
    symlinkSync(resolve('node_modules', name), join(built, 'node_modules', name), 'dir');
  }
  const result = run(built, 'esbuild.config.mjs', ['production']);
  expect(result.status, result.output).toBe(0);
}, 20_000);

afterAll(() => {
  for (const root of roots.reverse()) rmSync(root, { recursive: true, force: true });
});

function fixture() {
  const cwd = temp();
  for (const file of [...files, 'scripts', 'main.js', 'styles.css', '.bundle-notices.json']) {
    if (existsSync(join(built, file))) copy(join(built, file), join(cwd, file));
  }
  // Read-only dependency sharing: no test mutates package sources.
  symlinkSync(join(built, 'node_modules'), join(cwd, 'node_modules'), 'dir');
  const read = (file: string) => readFileSync(join(cwd, file), 'utf8');
  const write = (file: string, text: string) => {
    mkdirSync(dirname(join(cwd, file)), { recursive: true });
    writeFileSync(join(cwd, file), text);
  };
  const snapshot = () => {
    const result: Record<string, string> = {};
    function walk(dir: string) {
      for (const entry of readdirSync(join(cwd, dir), { withFileTypes: true })) {
        const name = join(dir, entry.name);
        if (entry.isDirectory()) { result[name] = 'directory'; walk(name); }
        else if (entry.isSymbolicLink()) result[name] = `symlink:${readlinkSync(join(cwd, name))}`;
        else if (entry.isFile()) result[name] = createHash('sha256').update(readFileSync(join(cwd, name))).digest('hex');
      }
    }
    walk('');
    return result;
  };
  return { cwd, read, write, snapshot, run: (args: string[] = []) => run(cwd, 'scripts/check-release-readiness.mjs', args) };
}

function setFixtureVersion(f: ReturnType<typeof fixture>, version: string) {
  const manifest = JSON.parse(f.read('manifest.json'));
  manifest.version = version;
  f.write('manifest.json', JSON.stringify(manifest));
  const pkg = JSON.parse(f.read('package.json'));
  pkg.version = version;
  f.write('package.json', JSON.stringify(pkg));
  const lock = JSON.parse(f.read('package-lock.json'));
  lock.version = version;
  lock.packages[''].version = version;
  f.write('package-lock.json', JSON.stringify(lock));
  return manifest.minAppVersion;
}

function futureVersion(f: ReturnType<typeof fixture>, version = '99.0.0') {
  const minimum = setFixtureVersion(f, version);
  const versions = JSON.parse(f.read('versions.json'));
  versions[version] = minimum;
  f.write('versions.json', JSON.stringify(versions));
}

// Real subprocesses and filesystem fixtures need bounded headroom on ARM when
// the notices suite is concurrently building; do not relax global test limits.
describe('read-only local prerequisites and publication preflight', { timeout: 20_000 }, () => {
  it('passes local source prerequisites but clearly reports publication blocks, without writing', () => {
    const f = fixture();
    // Reproduce the historical source-only transition even after a release bump.
    setFixtureVersion(f, '3.7.2');
    const before = f.snapshot();
    const result = f.run();
    expect(result.status, result.output).toBe(0);
    expect(result.output).toContain('Local prerequisites passed');
    expect(result.output).toContain('NOT publication readiness');
    expect(result.output).toContain('Publication BLOCKED: versions.json[3.7.2]');
    expect(result.output).toContain('Release retention verified');
    expect(result.output).toContain('Native acceptance: not evaluated');
    for (const file of ['main.js', 'styles.css', 'manifest.json']) {
      const hash = createHash('sha256').update(f.read(file)).digest('hex');
      expect(result.output).toContain(hash);
    }
    expect(f.snapshot()).toEqual(before);
  });

  it('still fails strict publication preflight for the unversioned minimum, not approved retention', () => {
    const f = fixture();
    setFixtureVersion(f, '3.7.2');
    const before = f.snapshot();
    const result = f.run(['--publication']);
    expect(result.status).toBe(1);
    expect(result.output).toContain('Publication BLOCKED: versions.json[3.7.2]');
    expect(result.output).toContain('Release retention verified');
    expect(result.output).not.toContain('Publication BLOCKED: Release retention');
    expect(result.output).toContain('not a remote trigger interlock');
    expect(f.snapshot()).toEqual(before);
  });

  it('passes technical preflight with aligned future metadata while keeping native acceptance separate', () => {
    const f = fixture();
    futureVersion(f);
    const result = f.run(['--publication']);
    expect(result.status, result.output).toBe(0);
    expect(result.output).toContain('Release retention verified');
    expect(result.output).toContain('Native acceptance: not evaluated');
    expect(result.output).toContain('Owner authorization');
    expect(result.output).not.toContain('Publication BLOCKED');
    expect(result.output).not.toContain('source-only transition is not publishable');
    expect(f.run().status).toBe(0);
  });

  it('rejects prerelease catalogue metadata even though the version lifecycle supports it', () => {
    const f = fixture();
    futureVersion(f, '99.0.0-beta.1');
    expect(f.run().status).toBe(0);
    const result = f.run(['--publication']);
    expect(result.status).toBe(1);
    expect(result.output).toContain('stable x.y.z');
  });

  it('rejects unreviewed workflow bytes in source and publication mode, without writing', () => {
    const f = fixture();
    futureVersion(f);
    f.write('.github/workflows/release.yml', 'name: synthetic changed workflow\n');
    const result = f.run(['--publication']);
    expect(result.status).toBe(1);
    expect(result.output).toContain('unreviewed workflow');
    expect(result.output).toContain('retention');
    const before = f.snapshot();
    expect(f.run().status).toBe(1);
    expect(f.snapshot()).toEqual(before);
  });

  it.each(['prune', 'tag-delete', 'overwrite', 'comment-drift'])('rejects retention contract regression: %s', action => {
    const f = fixture();
    futureVersion(f);
    const workflow = f.read('.github/workflows/release.yml');
    f.write('.github/workflows/release.yml', action === 'overwrite'
      ? workflow.replace('overwrite_files: false', 'overwrite_files: true')
      : workflow + (action === 'prune' ? '\n      - run: gh release delete 3.7.0 --yes --cleanup-tag\n'
        : action === 'tag-delete' ? '\n      - run: git push origin :refs/tags/3.7.0\n' : '\n# unreviewed edit\n'));
    const before = f.snapshot();
    for (const args of [[], ['--publication']]) {
      const result = f.run(args);
      expect(result.status).toBe(1);
      expect(result.output).toContain('Release retention contract drift');
    }
    expect(f.snapshot()).toEqual(before);
  });

  for (const file of ['main.js', 'styles.css', 'manifest.json']) {
    it.each(['missing', 'empty', 'directory', 'symlink'])(`rejects ${file}: %s`, action => {
      const f = fixture();
      const path = join(f.cwd, file);
      if (action === 'empty') f.write(file, '');
      else {
        rmSync(path);
        if (action === 'directory') mkdirSync(path);
        if (action === 'symlink') symlinkSync(join(built, file), path);
      }
      const before = f.snapshot();
      const result = f.run();
      expect(result.status).toBe(1);
      expect(result.output).toContain(file);
      expect(f.snapshot()).toEqual(before);
    });
  }

  it.each(['main.js', 'THIRD-PARTY-NOTICES.md', '.bundle-notices.json'])('rejects altered notices evidence %s through the existing verifier', file => {
    const f = fixture();
    f.write(file, f.read(file) + '\nsynthetic drift');
    const result = f.run();
    expect(result.status).toBe(1);
    expect(result.output).toContain('notices');
  });

  it.each(['LICENSE', checklist, 'README.md', 'README.ru.md', '.github/workflows/release.yml'])('fails closed on missing %s', file => {
    const f = fixture();
    rmSync(join(f.cwd, file));
    const before = f.snapshot();
    const result = f.run();
    expect(result.status).toBe(1);
    expect(result.output).toContain(file);
    expect(f.snapshot()).toEqual(before);
  });

  it.each(['README.md', 'README.ru.md'])('requires purpose, desktop/minimum and network/public disclosure in %s', file => {
    const f = fixture();
    f.write(file, '# Protocol Former\nNo actual disclosures.\n');
    const result = f.run();
    expect(result.status).toBe(1);
    expect(result.output).toContain(file);
  });

  it('rejects mismatched package metadata instead of treating strict mode as the only version check', () => {
    const f = fixture();
    const pkg = JSON.parse(f.read('package.json'));
    pkg.version = '9.9.9';
    f.write('package.json', JSON.stringify(pkg));
    expect(f.run().status).toBe(1);
    expect(f.run().output).toContain('package.json');
  });

  it.each(['package.json', 'package-lock.json', 'manifest.json', 'versions.json'].flatMap(file =>
    ['null', '[]', '{"truncated":'].map(value => ({ file, value }))))('rejects malformed metadata $file=$value without writing', ({ file, value }) => {
    const f = fixture();
    f.write(file, value);
    const before = f.snapshot();
    const result = f.run();
    expect(result.status).toBe(1);
    expect(f.snapshot()).toEqual(before);
  });

  it('rejects overlong catalogue descriptions', () => {
    const f = fixture();
    const manifest = JSON.parse(f.read('manifest.json'));
    manifest.description = 'x'.repeat(250) + '.';
    f.write('manifest.json', JSON.stringify(manifest));
    expect(f.run().status).toBe(1);
    expect(f.run().output).toContain('250');
  });

  it.each([{ args: ['--publish'] }, { args: ['--publication', '--publication'] }, { args: ['--write'] }])('rejects unsupported arguments $args without writing', ({ args }) => {
    const f = fixture();
    const before = f.snapshot();
    const result = f.run(args);
    expect(result.status).toBe(1);
    expect(result.output).toContain('Unknown');
    expect(f.snapshot()).toEqual(before);
  });

  it('wires local prerequisites and preserves every stable release/tag/asset without pruning or replacement', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg.scripts['check:readiness']).toBe('node scripts/check-release-readiness.mjs');
    expect(pkg.scripts['check:publication']).toBe('node scripts/check-release-readiness.mjs --publication');
    const releaseChecks = pkg.scripts['check:release'].split(' && ');
    expect(releaseChecks).toContain('npm run check:readiness');
    expect(releaseChecks).not.toContain('npm run check:notices'); // Readiness already verifies notices.
    const workflow = readFileSync('.github/workflows/release.yml', 'utf8');
    expect(workflow).not.toMatch(/Prune old|KEEP=|gh release delete|--cleanup-tag|git push origin/);
    expect(workflow).toMatch(/^\s+overwrite_files: false$/m);
    for (const asset of ['main.js', 'styles.css', 'manifest.json']) expect(workflow).toContain(asset);
    expect(workflow.indexOf('npm run check:metadata:release')).toBeLessThan(workflow.indexOf('uses: softprops/action-gh-release@'));
    expect(workflow.indexOf('npm run check:release')).toBeLessThan(workflow.indexOf('uses: softprops/action-gh-release@'));
  });
});
