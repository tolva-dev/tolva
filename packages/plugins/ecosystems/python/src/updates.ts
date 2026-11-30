import { pairedUpdates, tableUpdates, type DependencyUpdateReader } from '@tolva/plugin';
import { importNames } from './imports.ts';
import { pypiUpstream } from './pypi.ts';

const pinned = /^([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?\s*==\s*([^\s;\\#]+)/;
const requirements = /(^|\/)requirements[^/]*\.txt$/;
const tableLockfiles = /(^|\/)(uv|poetry|pdm)\.lock$/;

/** PyPI packages pinned in requirements files or locked by uv, Poetry, or PDM. */
export const pipUpdates: DependencyUpdateReader = {
  ecosystem: 'pip',
  name: 'PyPI',
  read: (file) => {
    if (requirements.test(file.path)) return pairedUpdates(file, pinned, 'pip');
    return tableLockfiles.test(file.path) ? tableUpdates(file, 'pip') : [];
  },
  references: (name) =>
    importNames(name).flatMap((module) => [
      `import ${module}`,
      `from ${module} import`,
      `from ${module}.`,
    ]),
  ignore: [
    '**/requirements*.txt',
    '**/requirements*.in',
    '**/pyproject.toml',
    '**/Pipfile',
    '**/setup.cfg',
  ],
  upstream: pypiUpstream,
};
