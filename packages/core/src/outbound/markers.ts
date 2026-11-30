/** Every marker tolva writes starts with this, so any text holding it is tolva's own. */
export const tolvaMarkerPrefix = '<!-- tolva:';

/** The marker on bodies and comments tolva writes. */
export const ownMarker = `${tolvaMarkerPrefix}own -->`;

/** Appends tolva's own marker unless the text already ends with it. */
export function markOwn(text: string): string {
  return text.endsWith(ownMarker) ? text : `${text}\n\n${ownMarker}`;
}

/** Whether tolva wrote the text: it carries one of tolva's markers. */
export function isOwn(text: string): boolean {
  return text.includes(tolvaMarkerPrefix);
}

/** The hidden marker that ties an issue to what it is about. */
export function fingerprintMarker(value: string): string {
  if (!isFingerprintValue(value)) throw new Error(`Invalid issue fingerprint: ${value}`);
  return `${fingerprintPrefix}${value} -->`;
}

/** The fingerprint in the text's marker, if it has one. */
export function readFingerprint(text: string): string | undefined {
  const start = text.indexOf(fingerprintPrefix);
  if (start < 0) return undefined;
  const value = text.slice(start + fingerprintPrefix.length).split(' -->')[0] ?? '';
  return isFingerprintValue(value) ? value : undefined;
}

/** The marker of a summary comment, one per pull request and name: `verify`, `land`, … */
export function summaryMarker(name: string): string {
  if (!/^[a-z][a-z-]*$/.test(name)) throw new Error(`Invalid summary marker name: ${name}`);
  return `${tolvaMarkerPrefix}${name} -->`;
}

/** The marker that binds a revise attempt to the head it was made for. */
export function reviseMarker(head: string): string {
  if (!/^[0-9a-zA-Z]+$/.test(head)) throw new Error(`Invalid revise head: ${head}`);
  return `${reviseAttemptPrefix}${head} -->`;
}

/**
 * The marker that stops Revise on a head where the agent is blocked, without counting as one of
 * its attempts.
 */
export function reviseBlockedMarker(head: string): string {
  if (!/^[0-9a-zA-Z]+$/.test(head)) throw new Error(`Invalid revise head: ${head}`);
  return `${tolvaMarkerPrefix}revise-blocked ${head} -->`;
}

/** Any revise attempt's marker, whatever head it names. */
export const reviseAttemptPrefix = `${tolvaMarkerPrefix}revise `;

/** The marker on a review whose verdict a later head with the same patch may reuse. */
export function reviewMarker({ patch, verdict }: { patch: string; verdict: 'pass' | 'fail' }) {
  if (!/^[0-9a-f]+$/.test(patch)) throw new Error(`Invalid review patch id: ${patch}`);
  return `${tolvaMarkerPrefix}review patch=${patch} verdict=${verdict} -->`;
}

/** The patch id and verdict in a review's marker, if it has one. */
export function readReviewMarker(text: string) {
  const match = /<!-- tolva:review patch=([0-9a-f]+) verdict=(pass|fail) -->/.exec(text);
  return match ? { patch: match[1] ?? '', verdict: match[2] as 'pass' | 'fail' } : undefined;
}

const fingerprintPrefix = `${tolvaMarkerPrefix}fingerprint `;

const fingerprintChars = new Set(
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._:/@-'.split(''),
);

function isFingerprintValue(value: string): boolean {
  return value.length > 0 && [...value].every((char) => fingerprintChars.has(char));
}
