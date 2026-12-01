#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { lstatSync, readFileSync } from 'node:fs';
import { validatePluginMetadata } from './plugin-metadata.mjs';
import { checkThirdPartyNotices } from './third-party-notices.mjs';

// Owner-approved keep-all-stable policy: no pruning, no asset replacement.
// Pin reviewed workflow bytes; unknown changes fail both source and strict
// modes. Review actual semantics before updating this hash, never just rehash.
const RETAIN_ALL_WORKFLOW_SHA256 = '71e4409088baa38d36e61d35b6b16d8152b550ab49938f2dc85a2dfa5e867574';
const API_INVENTORY = '.rpiv/artifacts/research/2026-12-01_pf10-host-api-inventory.md';
const CHECKLIST = 'RELEASE_READINESS.md';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');

try {
  const args = process.argv.slice(2);
  if (args.length > 1 || (args.length === 1 && args[0] !== '--publication')) {
    throw new Error('Unknown readiness option; use no arguments or --publication (read-only)');
  }
  const publication = args.length === 1;
  const errors = [];
  const blockers = [];
  const read = file => {
    try {
      const stat = lstatSync(file);
      if (!stat.isFile() || stat.size === 0) throw new Error('must be a nonempty regular file (no symlinks)');
      return readFileSync(file);
    } catch (error) {
      errors.push(`${file}: ${error.message}`);
      return null;
    }
  };
  const json = file => {
    const bytes = read(file);
    if (!bytes) return null;
    try { return JSON.parse(bytes.toString('utf8')); }
    catch (error) { errors.push(`${file}: ${error.message}`); return null; }
  };

  // Source metadata may use ONLY the narrow PF-10 documented transition.
  const metadata = { pkg: json('package.json'), lock: json('package-lock.json'),
    manifest: json('manifest.json'), versions: json('versions.json') };
  const source = validatePluginMetadata(metadata);
  errors.push(...source.errors);
  for (const notice of source.notices) console.log(`NOTE: ${notice}`);
  blockers.push(...validatePluginMetadata(metadata, { release: true }).errors);
  const manifest = metadata.manifest;
  if (typeof manifest?.description === 'string' && [...manifest.description].length > 250) {
    errors.push('manifest description exceeds catalogue maximum of 250 characters');
  }
  if (typeof manifest?.version !== 'string' || !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(manifest.version)) {
    blockers.push('Catalogue publication requires a stable x.y.z version and exact matching tag (no v prefix or prerelease).');
  }

  // Present local bytes only; hashes do not establish source freshness or public
  // availability. check:release builds first. Existing PF-11 verifier is reused.
  for (const file of ['main.js', 'styles.css', 'manifest.json']) {
    const bytes = read(file);
    if (bytes) console.log(`Asset ${file}: ${bytes.length} bytes; SHA-256 ${hash(bytes)}`);
  }
  try {
    checkThirdPartyNotices();
    console.log('Built-bundle notices: verified with matching local esbuild report.');
  } catch (error) { errors.push(`Built-bundle notices: ${error.message}`); }

  const api = read(API_INVENTORY)?.toString('utf8');
  if (api && (!api.includes(manifest?.minAppVersion ?? 'INVALID') || !api.includes('runtime'))) {
    errors.push(`${API_INVENTORY}: must document the declared minimum and runtime limitations`);
  }
  read('LICENSE');
  const checklist = read(CHECKLIST)?.toString('utf8');
  if (checklist && !['PF-13', 'retention', 'https://community.obsidian.md', 'Publication blockers'].every(text => checklist.includes(text))) {
    errors.push(`${CHECKLIST}: missing publication blockers, retention, PF-13 or official submission route`);
  }
  // Bounded textual-presence checks, NOT a natural-language policy audit.
  // Keep the full manual disclosure/licensing/native matrix in the checklist.
  for (const [file, purpose, desktop, networkHeading, patientWarning] of [
    ['README.md', 'radiologists', 'desktop-only', '## Network and privacy', 'patient data'],
    ['README.ru.md', 'врачу-рентгенологу', 'настольной', '## Сеть и конфиденциальность', 'данные пациентов'],
  ]) {
    const text = read(file)?.toString('utf8');
    if (!text) continue;
    const sections = text.split(/^## /m);
    const network = sections.find(section => section.startsWith(networkHeading.slice(3) + '\n')) ?? '';
    if (!['Protocol Former', purpose, desktop, manifest?.minAppVersion ?? 'INVALID', API_INVENTORY, CHECKLIST].every(value => text.includes(value))) {
      errors.push(`${file}: missing purpose, desktop/minimum, API evidence or readiness checklist`);
    }
    if (!['https://library.radiprotocol.pro', 'https://radiprotocol.pages.dev', '/api/submit', '/api/submissions/', 'GitHub', patientWarning].every(value => network.includes(value))) {
      errors.push(`${file}: missing network/public submission disclosures`);
    }
  }

  const workflow = read('.github/workflows/release.yml');
  if (workflow && hash(workflow) === RETAIN_ALL_WORKFLOW_SHA256) {
    console.log('Release retention verified: keep all stable releases, exact tags and assets; no pruning; overwrite_files=false.');
  } else {
    const message = 'Release retention contract drift: missing or unreviewed workflow bytes; review keep-all-stable/no-overwrite policy before updating the fingerprint.';
    errors.push(message);
    blockers.push(message);
  }

  for (const error of errors) console.error(`FAIL: ${error}`);
  console.log(errors.length ? 'Local prerequisites failed.' : 'Local prerequisites passed — NOT publication readiness.');
  for (const blocker of blockers) console.log(`Publication BLOCKED: ${blocker}`);
  console.log('Native acceptance: OPEN / not evaluated here (minimum/current host, keyboard/focus, screen reader, multi-editor/sync).');
  console.log(`Owner authorization, native acceptance, fresh public asset/history verification and catalogue review remain separate; see ${CHECKLIST}.`);
  console.log('Read-only local preflight; not a remote trigger interlock. No build, copy, network, version, tag, release or workflow mutation.');
  if (errors.length || (publication && blockers.length)) process.exitCode = 1;
} catch (error) {
  console.error(`Release readiness check failed: ${error.message}`);
  process.exitCode = 1;
}
