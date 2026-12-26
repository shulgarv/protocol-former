import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { builtFixture, cleanupNoticesFixtures, fixture } from './helpers/third-party-notices-fixture';

afterEach(cleanupNoticesFixtures, 30_000);

describe('PF-11 third-party notices tamper and missing artifact checks', () => {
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
});
