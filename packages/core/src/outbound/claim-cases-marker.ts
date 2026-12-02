import { tolvaMarkerPrefix } from './markers.ts';

/**
 * The hidden marker on a claim cases pull request's body, one per feature it adds cases to, so a
 * later draft leaves that feature to it while it is open.
 */
export function claimCasesMarker(feature: string): string {
  if (!featurePattern.test(feature)) throw new Error(`Invalid feature id: ${feature}`);
  return `${prefix}${feature}${suffix}`;
}

const prefix = `${tolvaMarkerPrefix}claim-cases `;
const suffix = ' -->';
const featurePattern = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
