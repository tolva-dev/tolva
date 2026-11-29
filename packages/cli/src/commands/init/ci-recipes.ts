import type { FileSystem, RepoFacts } from '@tolva/core';

/** CI steps that test one ecosystem and write the reports tolva reads; steps are YAML lines. */
export interface CiRecipe {
  id: string;
  applies(facts: RepoFacts, fs: FileSystem): Promise<boolean>;
  /** Actions the steps use, pinned when the workflow is written. */
  actions: string[];
  steps(fs: FileSystem, facts: RepoFacts, pin: (action: string) => string): Promise<string[]>;
  reports: { lcov: string; junit: string };
}

const step = (lines: string[]) =>
  lines.map((line, index) => `${index === 0 ? '      - ' : '        '}${line}`);
const run = (name: string, command: string) => step([`name: ${name}`, `run: ${command}`]);

export const ciRecipes: CiRecipe[] = [
  {
    id: 'javascript-vitest',
    applies: async (facts, fs) =>
      facts.languages.includes('javascript') && (await hasDependency(fs, 'vitest')),
    actions: ['pnpm/action-setup', 'actions/setup-node'],
    reports: { lcov: 'reports/coverage/lcov.info', junit: 'reports/junit.xml' },
    steps: async (fs, facts, pin) => {
      const manager =
        facts.packageManagers.find((each) => ['pnpm', 'yarn', 'npm'].includes(each)) ?? 'npm';
      const versionFile =
        (await fs.read('.nvmrc')) !== undefined
          ? '.nvmrc'
          : (await fs.read('.node-version')) !== undefined
            ? '.node-version'
            : undefined;
      const coverage =
        (await hasDependency(fs, '@vitest/coverage-v8')) ||
        (await hasDependency(fs, '@vitest/coverage-istanbul'));
      const install = {
        pnpm: 'pnpm install --frozen-lockfile',
        yarn: 'yarn install --frozen-lockfile',
        npm: 'npm ci',
      }[manager];
      const coverageFlags = coverage
        ? ' --coverage.enabled --coverage.reporter=lcov --coverage.reportsDirectory=reports/coverage'
        : '';
      return [
        ...(manager === 'pnpm' ? step([`uses: ${pin('pnpm/action-setup')}`]) : []),
        ...step([
          `uses: ${pin('actions/setup-node')}`,
          'with:',
          versionFile ? `  node-version-file: ${versionFile}` : '  node-version: lts/*',
          `  cache: ${manager}`,
        ]),
        ...run('Install', install ?? 'npm ci'),
        ...run(
          'Test with JUnit and coverage',
          `npx vitest run --reporter=default --reporter=junit --outputFile.junit=reports/junit.xml${coverageFlags}`,
        ),
      ];
    },
  },
  {
    id: 'python-pytest',
    applies: async (facts, fs) =>
      facts.languages.includes('python') &&
      (await mentions(
        fs,
        ['pyproject.toml', 'requirements.txt', 'requirements-dev.txt', 'setup.cfg'],
        'pytest',
      )),
    actions: ['actions/setup-python', 'astral-sh/setup-uv'],
    reports: { lcov: 'reports/lcov.info', junit: 'reports/junit.xml' },
    steps: async (fs, facts, pin) => {
      const versionFile = (await fs.read('.python-version')) !== undefined;
      const pytest =
        'pytest --junitxml=reports/junit.xml --cov --cov-report=lcov:reports/lcov.info';
      const setup = step([
        `uses: ${pin('actions/setup-python')}`,
        'with:',
        versionFile ? '  python-version-file: .python-version' : "  python-version: '3.13'",
      ]);
      if (facts.packageManagers.includes('uv'))
        return [
          ...setup,
          ...step([`uses: ${pin('astral-sh/setup-uv')}`]),
          ...run('Install', 'uv sync'),
          ...run('Test with JUnit and coverage', `uv run --with pytest-cov ${pytest}`),
        ];
      const requirements =
        (await fs.read('requirements.txt')) !== undefined ? '-r requirements.txt' : '-e .';
      return [
        ...setup,
        ...run('Install', `pip install ${requirements} pytest pytest-cov`),
        ...run('Test with JUnit and coverage', pytest),
      ];
    },
  },
  {
    id: 'go',
    applies: async (facts) => facts.packageManagers.includes('gomod'),
    actions: ['actions/setup-go'],
    reports: { lcov: 'reports/lcov.info', junit: 'reports/junit.xml' },
    steps: async (_fs, _facts, pin) => [
      ...step([`uses: ${pin('actions/setup-go')}`, 'with:', '  go-version-file: go.mod']),
      ...run(
        'Test with JUnit and coverage',
        'mkdir -p reports && go run gotest.tools/gotestsum@latest --junitfile reports/junit.xml -- -coverprofile=reports/cover.out ./...',
      ),
      ...run(
        'Convert coverage to lcov',
        'go run github.com/jandelgado/gcov2lcov@latest -infile reports/cover.out -outfile reports/lcov.info',
      ),
    ],
  },
];

async function hasDependency(fs: FileSystem, name: string): Promise<boolean> {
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

async function mentions(fs: FileSystem, paths: string[], word: string): Promise<boolean> {
  const texts = await Promise.all(paths.map((path) => fs.read(path)));
  return texts.some((text) => text?.includes(word));
}
