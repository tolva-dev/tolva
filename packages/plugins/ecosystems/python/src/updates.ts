import {
  keyedUpdates,
  keyLine,
  pairedUpdates,
  tableUpdates,
  type ChangedLines,
  type DependencyUpdateReader,
} from '@tolva/plugin';
import { importNames } from './imports.ts';
import { pypiUpstream } from './pypi.ts';

const pinned = /^([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?\s*==\s*([^\s;\\#]+)/;
const requirements = /(^|\/)requirements[^/]*\.txt$/;
const tableLockfiles = /(^|\/)(uv|poetry|pdm)\.lock$/;
const pipfileLock = /(^|\/)Pipfile\.lock$/;
const pipfilePackages = {
  key: keyLine(/^"([^"]+)": \{$/),
  version: /^"version": "==([^"]+)",?$/,
};

/** PyPI packages pinned in requirements files or locked by uv, Poetry, PDM, or Pipenv. */
export const pipUpdates: DependencyUpdateReader = {
  ecosystem: 'pip',
  name: 'PyPI',
  read: readUpdates,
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

/** Pipfile.lock is JSON: a package's `version` follows its hashes, so its key is found in the hunk. */
function readUpdates(file: ChangedLines) {
  if (requirements.test(file.path)) return pairedUpdates(file, pinned, 'pip');
  if (pipfileLock.test(file.path)) return keyedUpdates(file, 'pip', pipfilePackages);
  return tableLockfiles.test(file.path) ? tableUpdates(file, 'pip') : [];
}
