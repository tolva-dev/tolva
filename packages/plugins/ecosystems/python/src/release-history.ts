import { jsonField, type ReleaseHistorySource } from '@tolva/plugin';

/**
 * PyPI's project documents: each version dated by its earliest upload, and `info.version`, the
 * latest version PyPI names. A version without files has no date.
 */
export const pypiReleaseHistory: ReleaseHistorySource = {
  registry: 'pypi',
  packageManagers: ['poetry', 'uv'],
  url: (name) => `https://pypi.org/pypi/${encodeURIComponent(name)}/json`,
  headers: { accept: 'application/json' },
  read: (body) => {
    const releases = jsonField(body, 'releases');
    const latest = jsonField(jsonField(body, 'info'), 'version');
    if (typeof releases !== 'object' || releases === null)
      throw new Error('PyPI: no releases in the document');
    const dates = Object.fromEntries(
      Object.entries(releases).flatMap(([version, files]) => {
        const date = firstUpload(files);
        return date === undefined ? [] : [[version, date]];
      }),
    ) as Record<string, string>;
    return { ...(typeof latest === 'string' && { latest }), dates };
  },
};

function firstUpload(files: unknown): string | undefined {
  const times = (Array.isArray(files) ? files : [])
    .map((file) => jsonField(file, 'upload_time_iso_8601'))
    .filter((time): time is string => typeof time === 'string');
  return times.toSorted()[0];
}
