import { tolvaMarkerPrefix } from './markers.ts';

/**
 * The hidden marker on a claim cases pull request's body, one per feature it adds cases to, so a
 * later draft leaves that feature to it while it is open.
 */
export function claimCasesMarker(feature: string): string {
  if (!featurePattern.test(feature)) throw new Error(`Invalid feature id: ${feature}`);
  return `${prefix}${feature}${suffix}`;
}

/**
 * The features a body's markers name. Only the writer puts them there (it removes every tolva
 * marker from the text it is given), so they are trusted only on tolva's own pull requests.
 */
export function readClaimCasesMarkers(body: string): string[] {
  return body
    .split('\n')
    .filter((line) => line.startsWith(prefix) && line.endsWith(suffix))
    .map((line) => line.slice(prefix.length, -suffix.length))
    .filter((feature) => featurePattern.test(feature));
}

const prefix = `${tolvaMarkerPrefix}claim-cases `;
const suffix = ' -->';
const featurePattern = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
