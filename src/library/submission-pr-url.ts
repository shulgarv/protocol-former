// One trust policy for wire responses, saved receipts and external opening.
// The bundled registry submits to shulgarv/radiprotocol-library-backend.
// vegacepticon is its verified historical GitHub redirect (old receipts).
// Custom registry endpoints do NOT authorize arbitrary repos or Enterprise hosts.
const PR_URL = /^https:\/\/github\.com\/(?:shulgarv|vegacepticon)\/radiprotocol-library-backend\/pull\/([1-9][0-9]*)$/i;

/** Accept an exact absolute PR URL, never a repaired/normalized input. The raw
 * spelling check also rejects URL-parser repairs: whitespace, backslashes,
 * encoded/dot path segments, empty userinfo and explicit default ports. */
export function parseSubmissionPrUrl(value: unknown): { url: string; number: number } | null {
  if (typeof value !== 'string') return null;
  const match = PR_URL.exec(value);
  if (match === null || match[0] !== value) return null;
  const number = Number(match[1]);
  if (!Number.isSafeInteger(number)) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'github.com' || url.port !== '' ||
        url.username !== '' || url.password !== '' || url.search !== '' || url.hash !== '') return null;
    return { url: value, number };
  } catch { return null; }
}

/** Recheck immediately before opening, even if the UI already checked at render. */
export function openSubmissionPrUrl(value: unknown): void {
  const pr = parseSubmissionPrUrl(value);
  if (pr !== null) window.open(pr.url, '_blank', 'noopener,noreferrer');
}
