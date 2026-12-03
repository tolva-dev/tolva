import { jsonField, type ReleaseHistorySource } from '@tolva/plugin';

/** crates.io's crate documents: every version's `created_at` and the latest stable version. */
export const cratesReleaseHistory: ReleaseHistorySource = {
  registry: 'crates',
  packageManagers: ['cargo'],
  url: (name) => `https://crates.io/api/v1/crates/${encodeURIComponent(name)}`,
  headers: { 'user-agent': 'tolva (https://github.com/tolva-dev/tolva)' },
  read: (body) => {
    const versions = jsonField(body, 'versions');
    const latest = jsonField(jsonField(body, 'crate'), 'max_stable_version');
    if (!Array.isArray(versions)) throw new Error('crates.io: no versions in the document');
    const dates = Object.fromEntries(
      versions.flatMap((each) => {
        const [num, date] = [jsonField(each, 'num'), jsonField(each, 'created_at')];
        return typeof num === 'string' && typeof date === 'string' ? [[num, date]] : [];
      }),
    ) as Record<string, string>;
    return { ...(typeof latest === 'string' && { latest }), dates };
  },
};
