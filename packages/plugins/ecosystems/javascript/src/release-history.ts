import { jsonField, type ReleaseHistorySource } from '@tolva/plugin';

/** The npm registry's full package documents: `time` by version and the `latest` dist-tag. */
export const npmReleaseHistory: ReleaseHistorySource = {
  registry: 'npm',
  packageManagers: ['pnpm', 'npm', 'yarn'],
  url: (name) => `https://registry.npmjs.org/${encodeURIComponent(name).replace(/^%40/, '@')}`,
  headers: { accept: 'application/json' },
  read: (body) => {
    const time = jsonField(body, 'time');
    const latest = jsonField(jsonField(body, 'dist-tags'), 'latest');
    if (typeof time !== 'object' || time === null) throw new Error('npm: no time in the document');
    const dates = Object.fromEntries(
      Object.entries(time).filter(
        ([version, date]) => typeof date === 'string' && !['created', 'modified'].includes(version),
      ),
    ) as Record<string, string>;
    return { ...(typeof latest === 'string' && { latest }), dates };
  },
  install: (name, version) => ['npm', 'install', '--global', `${name}@${version}`],
};
