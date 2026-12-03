import { hashComments, type Ecosystem, type FileSystem, type Plugin } from '@tolva/plugin';
import { pytestCoverageCommand } from './coverage.ts';
import { uvCommands } from './commands.ts';
import { pipInspect } from './licenses.ts';
import { pytestRecipe } from './recipe.ts';
import { python as pythonRuntime } from './runtime.ts';
import { pipUpdates } from './updates.ts';
import { pypiReleases } from './releases.ts';
import { lintRules } from './ruff/index.ts';
import { poetryDeclared, poetryPackages } from './poetry-lock.ts';
import { uvDeclared, uvPackages } from './uv-lock.ts';
import { pypiReleaseHistory } from './release-history.ts';
import { packageInits } from './api-entries.ts';

export const python: Ecosystem = {
  id: 'python',
  apiEntries: packageInits,
  commentMarkers: [{ ...hashComments, extensions: ['py'] }],
  sourceExtensions: ['py'],
  markers: [
    { file: 'pyproject.toml', fact: 'languages', value: 'python' },
    { file: 'requirements.txt', fact: 'languages', value: 'python' },
    { file: 'requirements.txt', fact: 'packageManagers', value: 'pip' },
    { file: 'poetry.lock', fact: 'packageManagers', value: 'poetry' },
    { file: 'uv.lock', fact: 'packageManagers', value: 'uv' },
  ],
  runtimes: [pythonRuntime],
  lockfiles: [
    {
      path: 'poetry.lock',
      packageManager: 'poetry',
      parse: poetryPackages,
      declared: poetryDeclared,
    },
    { path: 'uv.lock', packageManager: 'uv', parse: uvPackages, declared: uvDeclared },
  ],
  releaseHistories: [pypiReleaseHistory],
  linters: [
    {
      language: 'python',
      configs: ['ruff.toml', '.ruff.toml', '.flake8', '.pylintrc'],
      inline: linterSections,
    },
  ],
  updateEcosystems: { pip: 'pip', poetry: 'pip', uv: 'uv' },
  ciRecipes: [pytestRecipe],
  dependencyUpdates: [pipUpdates],
  commands: [uvCommands],
  typeEscapes: [
    {
      language: 'python',
      extensions: ['py'],
      code: /(?::|->)\s*Any\b/,
      directive: /#\s*type:\s*ignore/,
      comment: '#',
    },
  ],
  moduleRules: [lintRules],
  coverage: [pytestCoverageCommand],
};

export const plugin: Plugin = {
  name: '@tolva/plugin-ecosystems-python',
  ecosystems: [python],
  reports: [pipInspect],
  releaseRegistries: [pypiReleases],
};

export default plugin;

/** Linter settings in pyproject.toml or setup.cfg. */
async function linterSections(fs: FileSystem): Promise<boolean> {
  const config = `${(await fs.read('pyproject.toml')) ?? ''}\n${(await fs.read('setup.cfg')) ?? ''}`;
  return ['[tool.ruff', '[tool.pylint', '[flake8]'].some((section) => config.includes(section));
}
