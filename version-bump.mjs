import { readFileSync, writeFileSync } from 'fs';

import { isPluginVersion, validateManifest, validateVersions } from './scripts/plugin-metadata.mjs';

const targetVersion = process.env.npm_package_version;
if (!isPluginVersion(targetVersion)) throw new Error('Invalid target version: invoke through the authorized npm version lifecycle');

// Read and validate BOTH documents before either write. No historical remapping.
const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const versions = JSON.parse(readFileSync('versions.json', 'utf8'));
const errors = [...validateManifest(manifest), ...validateVersions(versions)];
if (errors.length) throw new Error(errors.join('\n'));
const { minAppVersion } = manifest;
if (Object.hasOwn(versions, targetVersion) && versions[targetVersion] !== minAppVersion) {
  throw new Error(`Refusing to overwrite historical minimum for ${targetVersion}`);
}

manifest.version = targetVersion;
versions[targetVersion] = minAppVersion;
writeFileSync('manifest.json', JSON.stringify(manifest, null, '\t'));
writeFileSync('versions.json', JSON.stringify(versions, null, '\t'));
