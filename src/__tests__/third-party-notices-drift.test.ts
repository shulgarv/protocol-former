import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { builtFixture, cleanupNoticesFixtures, fixture } from './helpers/third-party-notices-fixture';

afterEach(cleanupNoticesFixtures, 30_000);

describe('PF-11 third-party notices drift checks', () => {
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

  it('exposes a standalone notices check that rejects misspelled options', () => {
    const f = fixture();
    expect(f.run('scripts/check-third-party-notices.mjs', ['--wrtie']).status).toBe(1);
    const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
    expect(pkg.scripts['check:notices']).toBe('node scripts/check-third-party-notices.mjs');
  });
});
