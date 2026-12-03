import publishedHistory from './published-version-history.json' with { type: 'json' };

// Offline source/release contract. The verified public minimum supersedes
// the API-only floor; see .rpiv/artifacts/validation/2026-12-03_pf13-public-minimum.md.
const SOURCE_MIN_APP_VERSION = '1.7.4';
const PUBLISHED_BASELINE = { version: '3.7.2', minimum: '1.5.7' };
const coreVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const prereleaseIdentifier = /^(?:0|[1-9]\d*|\d*[A-Za-z-][\dA-Za-z-]*)$/;

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isStableVersion(value) {
  return typeof value === 'string' && !/\s/.test(value) && coreVersion.test(value);
}

export function isPluginVersion(value) {
  if (typeof value !== 'string' || /\s/.test(value)) return false;
  const match = /^(\d+\.\d+\.\d+)(?:-([\dA-Za-z.-]+))?(?:\+([\dA-Za-z.-]+))?$/.exec(value);
  return !!match && isStableVersion(match[1])
    && (!match[2] || match[2].split('.').every(part => prereleaseIdentifier.test(part)))
    && (!match[3] || match[3].split('.').every(part => /^[\dA-Za-z-]+$/.test(part)));
}

function belowMinimum(value) {
  const actual = value.split('.').map(Number);
  const minimum = SOURCE_MIN_APP_VERSION.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (actual[i] !== minimum[i]) return actual[i] < minimum[i];
  }
  return false;
}

function isHttpsUrl(value) {
  if (typeof value !== 'string' || !value || /\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !!url.hostname && !url.username && !url.password;
  } catch { return false; }
}

export function validateManifest(manifest) {
  if (!isRecord(manifest)) return ['manifest.json must be an object'];
  const errors = [];
  if (manifest.id !== 'radiprotocol') errors.push('manifest id must remain radiprotocol');
  if (manifest.isDesktopOnly !== true) errors.push('manifest isDesktopOnly must remain true');
  for (const field of ['name', 'author', 'description']) {
    if (typeof manifest[field] !== 'string' || !manifest[field].trim()) errors.push(`manifest ${field} must be nonempty`);
  }
  if (typeof manifest.description === 'string' && !manifest.description.endsWith('.')) errors.push('manifest description must end with a period');
  if (!isPluginVersion(manifest.version)) errors.push('manifest version must be a semantic version without a v prefix');
  if (!isStableVersion(manifest.minAppVersion) || belowMinimum(manifest.minAppVersion)) errors.push(`manifest minAppVersion must be a stable version >= ${SOURCE_MIN_APP_VERSION}`);
  if (!isHttpsUrl(manifest.authorUrl)) errors.push('manifest authorUrl must be an absolute HTTPS URL without credentials');
  if (Object.hasOwn(manifest, 'fundingUrl')) {
    const urls = isRecord(manifest.fundingUrl) ? Object.values(manifest.fundingUrl) : [manifest.fundingUrl];
    if (!urls.length || !urls.every(isHttpsUrl)) errors.push('manifest fundingUrl must be omitted or contain nonempty HTTPS URLs without credentials');
  }
  return errors;
}

export function validateVersions(versions) {
  if (!isRecord(versions)) return ['versions.json must be an object'];
  const errors = Object.entries(versions).flatMap(([version, minimum]) =>
    isPluginVersion(version) && isStableVersion(minimum) ? [] : [`versions.json has an invalid mapping for ${version}`]);
  // Frozen baseline through 3.7.2: future entries may be appended, never rewrite
  // or remove known historical declarations to satisfy a current source gate.
  for (const [version, minimum] of Object.entries(publishedHistory)) {
    if (versions[version] !== minimum) errors.push(`versions.json must preserve historical ${version} -> ${minimum}`);
  }
  return errors;
}

export function validatePluginMetadata({ pkg, manifest, lock, versions }, { release = false } = {}) {
  const errors = [...validateManifest(manifest), ...validateVersions(versions)];
  const notices = [];
  if (!isRecord(manifest) || !isRecord(versions)) return { errors, notices };
  if (pkg?.version !== manifest.version) errors.push('package.json version must equal manifest.json version');
  if (lock?.version !== manifest.version || lock?.packages?.['']?.version !== manifest.version) errors.push('package-lock.json root versions must equal manifest.json version');
  const sourceTransition = !release && manifest.version === PUBLISHED_BASELINE.version
    && manifest.minAppVersion === SOURCE_MIN_APP_VERSION
    && versions[manifest.version] === PUBLISHED_BASELINE.minimum;
  if (sourceTransition) notices.push(`unreleased source minimum ${SOURCE_MIN_APP_VERSION}; published ${PUBLISHED_BASELINE.version} history remains ${PUBLISHED_BASELINE.minimum}. A new authorized version is required before publication.`);
  else if (versions[manifest.version] !== manifest.minAppVersion) errors.push(`versions.json[${manifest.version}] must equal manifest minAppVersion ${manifest.minAppVersion}; source-only transition is not publishable`);
  return { errors, notices };
}
