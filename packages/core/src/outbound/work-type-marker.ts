import { tolvaMarkerPrefix } from './markers.ts';

/** The hidden marker on a Build pull request's body: the work type its recipe did, on its own line. */
export function workTypeMarker(workType: string): string {
  if (!workTypePattern.test(workType)) throw new Error(`Invalid work type: ${workType}`);
  return `${prefix}${workType}${suffix}`;
}

/**
 * The work type in a body's marker, if it has one. Only the writer puts the marker there (it removes
 * every tolva marker from the text it is given), so a caller trusts it only on tolva's own pull
 * request, as it trusts the other markers there.
 */
export function readWorkTypeMarker(body: string): string | undefined {
  const line = body.split('\n').find((each) => each.startsWith(prefix) && each.endsWith(suffix));
  const value = line?.slice(prefix.length, -suffix.length);
  return value && workTypePattern.test(value) ? value : undefined;
}

const prefix = `${tolvaMarkerPrefix}work-type `;
const suffix = ' -->';
const workTypePattern = /^[a-z][a-z0-9-]*$/;
