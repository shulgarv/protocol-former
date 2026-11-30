import { describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { Script, createContext } from 'node:vm';

function resolvePath(env: Record<string, string>): string | null {
  const output = execFileSync(process.execPath, ['--input-type=module', '-e', `
    import { resolveDevVaultPath } from './scripts/build-environment.mjs';
    console.log(JSON.stringify(resolveDevVaultPath(${JSON.stringify(env)})));
  `], { encoding: 'utf8' });
  return JSON.parse(output) as string | null;
}

describe('build dev-vault copy safety', () => {
  it.each(['production', 'development'])('loads the %s build without dotenv or vault writes in no-copy mode', async mode => {
    const copied: string[] = [];
    let dotenvLoads = 0;
    let builds = 0;
    const onEnd: Array<(result: { errors: unknown[] }) => void> = [];
    // Inject only module bindings; execute the actual configuration control flow.
    const source = readFileSync('esbuild.config.mjs', 'utf8')
      .replace(/^import .+;\n/gm, '')
      .replace("import('dotenv')", 'loadDotenv()');
    const runBuild = async () => {
      builds++;
      for (const finish of onEnd) finish({ errors: [] });
    };
    const context = createContext({
      process: { env: { OBSIDIAN_DEV_VAULT_COPY: '0', OBSIDIAN_DEV_VAULT_PATH: 'synthetic-vault' }, argv: ['', '', mode], exit: () => {} },
      loadDotenv: async () => { dotenvLoads++; throw new Error('dotenv must not load'); },
      resolveDevVaultPath: () => 'synthetic-vault',
      builtins: [],
      console,
      path: { join: (...parts: string[]) => parts.join('/') },
      fs: {
        readFileSync: () => '/* synthetic CSS */',
        writeFileSync: () => {},
        existsSync: () => true,
        mkdirSync: (target: string) => { copied.push(target); },
        copyFileSync: (_from: string, target: string) => { copied.push(target); },
      },
      esbuild: { context: async (config: { plugins: Array<{ setup(build: { onEnd(callback: (result: { errors: unknown[] }) => void): void }): void }> }) => {
        for (const plugin of config.plugins) plugin.setup({ onEnd: callback => { onEnd.push(callback); } });
        return { rebuild: runBuild, watch: runBuild };
      } },
    });
    await (new Script(`(async () => { ${source}\n })()`).runInContext(context) as Promise<void>);
    expect(builds).toBe(1);
    expect(dotenvLoads).toBe(0);
    expect(copied).toEqual([]);
  });

  it('explicit no-copy wins over a configured vault, including production builds', () => {
    expect(resolvePath({ OBSIDIAN_DEV_VAULT_COPY: '0', OBSIDIAN_DEV_VAULT_PATH: 'synthetic-vault' })).toBeNull();
  });

  it('preserves opt-in development copying when no override is supplied', () => {
    expect(resolvePath({ OBSIDIAN_DEV_VAULT_PATH: 'synthetic-vault' })).toBe('synthetic-vault');
    expect(resolvePath({})).toBeNull();
  });
});
