import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { builtFixture, cleanupNoticesFixtures, fixture } from './helpers/third-party-notices-fixture';

afterEach(cleanupNoticesFixtures, 30_000);

describe('PF-11 third-party notices bundle inventory checks', () => {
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
});
