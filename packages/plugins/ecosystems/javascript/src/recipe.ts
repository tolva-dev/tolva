import { ciRun, ciStep, type CiRecipe, type FileSystem, type RepoFacts } from '@tolva/plugin';
import { licenseListing } from './licenses.ts';

export const vitestRecipe: CiRecipe = {
  id: 'javascript-vitest',
  applies: async (facts, fs) =>
    facts.languages.includes('javascript') && (await hasDependency(fs, 'vitest')),
  actions: ['pnpm/action-setup', 'actions/setup-node'],
  reports: async (fs) => ({
    junit: 'reports/junit.xml',
    ...((await vitestCoverage(fs)) && { lcov: 'reports/coverage/lcov.info' }),
  }),
  licenses: licenseListing,
  runtime: (facts) => ({
    name: 'node',
    setup: managerOf(facts) === 'npm' ? [] : ['sudo corepack enable'],
  }),
  steps: async (fs, facts, pin) => {
    const manager = managerOf(facts);
    const versionFile = await nodeVersionFile(fs);
    const install = {
      pnpm: 'pnpm install --frozen-lockfile',
      yarn: 'yarn install --frozen-lockfile',
      npm: 'npm ci',
    }[manager];
    const coverageFlags = (await vitestCoverage(fs))
      ? ' --coverage.enabled --coverage.reporter=lcov --coverage.reportsDirectory=reports/coverage'
      : '';
    return [
      ...(manager === 'pnpm' ? ciStep([`uses: ${pin('pnpm/action-setup')}`]) : []),
      ...ciStep([
        `uses: ${pin('actions/setup-node')}`,
        'with:',
        versionFile ? `  node-version-file: ${versionFile}` : '  node-version: lts/*',
        `  cache: ${manager}`,
      ]),
      ...ciRun('Install', install ?? 'npm ci'),
      ...ciRun(
        'Test with JUnit and coverage',
        `npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/junit.xml${coverageFlags}`,
      ),
    ];
  },
};

function managerOf(facts: RepoFacts): string {
  return facts.packageManagers.find((each) => ['pnpm', 'yarn', 'npm'].includes(each)) ?? 'npm';
}

async function nodeVersionFile(fs: FileSystem): Promise<string | undefined> {
  if ((await fs.read('.nvmrc')) !== undefined) return '.nvmrc';
  return (await fs.read('.node-version')) !== undefined ? '.node-version' : undefined;
}

export async function vitestCoverage(fs: FileSystem): Promise<boolean> {
  return (
    (await hasDependency(fs, '@vitest/coverage-v8')) ||
    (await hasDependency(fs, '@vitest/coverage-istanbul'))
  );
}

export async function hasDependency(fs: FileSystem, name: string): Promise<boolean> {
  try {
    const manifest = JSON.parse((await fs.read('package.json')) ?? '{}') as Record<
      string,
      Record<string, string> | undefined
    >;
    return Boolean(manifest.devDependencies?.[name] ?? manifest.dependencies?.[name]);
  } catch {
    return false;
  }
}
