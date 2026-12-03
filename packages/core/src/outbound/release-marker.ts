import { tolvaMarkerPrefix } from './markers.ts';

/** The version a release candidate proposes and the tag it is compared with, when there is one. */
export interface ReleaseMarker {
  version: string;
  since?: string;
}

/** The hidden marker on a release candidate's body, on a line of its own. */
export function releaseMarker({ version, since }: ReleaseMarker): string {
  if (!valuePattern.test(version) || (since !== undefined && !valuePattern.test(since)))
    throw new Error(`Invalid release marker: ${version} ${since ?? ''}`);
  return `${prefix}version=${version}${since ? ` since=${since}` : ''}${suffix}`;
}

/**
 * The release a body's marker names. Only the writer puts it there, so a caller trusts it only on
 * a pull request from tolva's own release branch, as it trusts the other markers.
 */
export function readReleaseMarker(body: string): ReleaseMarker | undefined {
  const line = body.split('\n').find((each) => each.startsWith(prefix) && each.endsWith(suffix));
  const fields = new Map(
    (line?.slice(prefix.length, -suffix.length).split(' ') ?? []).map((field) => [
      field.slice(0, field.indexOf('=')),
      field.slice(field.indexOf('=') + 1),
    ]),
  );
  const version = fields.get('version');
  const since = fields.get('since');
  if (!version || !valuePattern.test(version)) return undefined;
  return { version, ...(since && valuePattern.test(since) && { since }) };
}

const prefix = `${tolvaMarkerPrefix}release `;
const suffix = ' -->';
const valuePattern = /^[A-Za-z0-9][A-Za-z0-9._+-]*$/;
