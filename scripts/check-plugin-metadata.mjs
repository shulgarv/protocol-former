#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { validatePluginMetadata } from './plugin-metadata.mjs';

try {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--release')) throw new Error('Unknown metadata option; supported: --release');
  const read = path => JSON.parse(readFileSync(path, 'utf8'));
  const result = validatePluginMetadata({
    pkg: read('package.json'), manifest: read('manifest.json'),
    lock: read('package-lock.json'), versions: read('versions.json'),
  }, { release: args.includes('--release') });
  for (const notice of result.notices) console.log(`NOTE: ${notice}`);
  if (result.errors.length) throw new Error(result.errors.join('\n'));
  console.log(`Plugin metadata check passed (${args.includes('--release') ? 'strict release' : 'source'} mode; runtime acceptance is separate).`);
} catch (error) {
  console.error(`Plugin metadata check failed: ${error.message}`);
  process.exitCode = 1;
}
