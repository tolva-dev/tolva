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

const fingerprintPrefix = `${tolvaMarkerPrefix}fingerprint `;

const fingerprintChars = new Set(
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789._:/@-'.split(''),
);

function isFingerprintValue(value: string): boolean {
  return value.length > 0 && [...value].every((char) => fingerprintChars.has(char));
}
