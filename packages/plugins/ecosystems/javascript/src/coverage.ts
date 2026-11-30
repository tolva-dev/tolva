import type { CoverageCommand, FixCommand, RepoFacts } from '@tolva/plugin';
import { hasDependency, vitestCoverage } from './recipe.ts';

/**
 * vitest with its coverage provider, after a lockfile-exact install that skips lifecycle scripts.
 * yarn is left out: Berry runs the release the repository commits (`yarnPath`).
 */
export const vitestCoverageCommand: CoverageCommand = {
  id: 'javascript-vitest',
  applies: async (facts, fs) =>
    managerOf(facts) !== undefined &&
    (await hasDependency(fs, 'vitest')) &&
    (await vitestCoverage(fs)),
  commands: (directory, facts) => {
    const manager = managerOf(facts) ?? 'npm';
    return [install[manager], vitest[manager](coverageArgs(directory))];
  },
};

type Manager = 'pnpm' | 'npm';

const install: Record<Manager, FixCommand> = {
  pnpm: { command: 'pnpm', args: ['install', '--frozen-lockfile', '--ignore-scripts'] },
  npm: { command: 'npm', args: ['ci', '--ignore-scripts', '--no-audit', '--no-fund'] },
};

const vitest: Record<Manager, (args: string[]) => FixCommand> = {
  pnpm: (args) => ({ command: 'pnpm', args: ['exec', 'vitest', ...args] }),
  npm: (args) => ({ command: 'npx', args: ['--no-install', 'vitest', ...args] }),
};

function coverageArgs(directory: string): string[] {
  return [
    'run',
    '--coverage.enabled',
    '--coverage.reporter=lcov',
    `--coverage.reportsDirectory=${directory}`,
  ];
}

function managerOf(facts: RepoFacts): Manager | undefined {
  return (['pnpm', 'npm'] as const).find((manager) => facts.packageManagers.includes(manager));
}
