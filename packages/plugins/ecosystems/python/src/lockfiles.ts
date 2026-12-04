import type { FileSystem, LockfileSpec } from '@tolva/plugin';
import { pipfileLocked } from './pipfile-lock.ts';
import { poetryDeclared, poetryPackages } from './poetry-lock.ts';
import { pyprojectDeclared } from './pyproject.ts';
import { keysOf, normalizedName, sections } from './toml-lines.ts';
import { uvDeclared, uvPackages } from './uv-lock.ts';

/** poetry.lock, expected where pyproject.toml configures Poetry and declares dependencies. */
export const poetryLock: LockfileSpec = {
  path: 'poetry.lock',
  packageManager: 'poetry',
  parse: poetryPackages,
  declared: poetryDeclared,
  expected: pyprojectExpecting('tool.poetry', 'poetry.lock'),
  unlocked: async (text, fs) => missingNames(await pyprojectNames(fs), poetryPackages(text)),
};

/** uv.lock, expected where pyproject.toml configures uv and declares dependencies. */
export const uvLock: LockfileSpec = {
  path: 'uv.lock',
  packageManager: 'uv',
  parse: uvPackages,
  declared: uvDeclared,
  expected: pyprojectExpecting('tool.uv', 'uv.lock'),
  unlocked: async (text, fs) => missingNames(await pyprojectNames(fs), uvPackages(text)),
};

/** Pipfile.lock, expected beside a Pipfile that names packages. */
export const pipfileLock: LockfileSpec = {
  path: 'Pipfile.lock',
  packageManager: 'pipenv',
  parse: pipfileLocked,
  expected: async (fs) => ((await pipfileNames(fs)).length > 0 ? ['Pipfile.lock'] : []),
  unlocked: async (text, fs) => missingNames(await pipfileNames(fs), pipfileLocked(text)),
};

function pyprojectExpecting(tool: string, path: string) {
  return async (fs: FileSystem): Promise<string[]> => {
    const text = (await fs.read('pyproject.toml')) ?? '';
    const configured = sections(text).some(
      ({ header }) => header === tool || header.startsWith(`${tool}.`),
    );
    return configured && (await pyprojectNames(fs)).length > 0 ? [path] : [];
  };
}

/** The dependencies the root pyproject.toml declares, without its own name. */
async function pyprojectNames(fs: FileSystem): Promise<string[]> {
  const declared = pyprojectDeclared((await fs.read('pyproject.toml')) ?? '');
  return [...declared.dependencies].filter((name) => name !== declared.name);
}

const pipfileSections = new Set(['packages', 'dev-packages']);

async function pipfileNames(fs: FileSystem): Promise<string[]> {
  const all = sections((await fs.read('Pipfile')) ?? '');
  return all
    .filter(({ header }) => pipfileSections.has(header))
    .flatMap(({ lines }) => keysOf(lines));
}

function missingNames(declared: string[], locked: { name: string }[]): string[] {
  const names = new Set(locked.map((each) => normalizedName(each.name)));
  return [...new Set(declared.filter((name) => !names.has(normalizedName(name))))].toSorted();
}
