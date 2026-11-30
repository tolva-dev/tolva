import type { CoverageCommand, FileSystem, FixCommand, RepoFacts } from '@tolva/plugin';
import { hasDependency, vitestCoverage } from './recipe.ts';

/** vitest with its coverage provider, after a lockfile-exact install that skips lifecycle scripts. */
export const vitestCoverageCommand = nodeCoverage({
  tool: 'vitest',
  measures: vitestCoverage,
  args: (directory) => [
    'run',
    '--coverage.enabled',
    '--coverage.reporter=lcov',
    `--coverage.reportsDirectory=${directory}`,
  ],
});

/** jest with its built-in coverage; `--ci` fails on missing snapshots instead of writing them. */
export const jestCoverageCommand = nodeCoverage({
  tool: 'jest',
  measures: async () => true,
  args: (directory) => [
    '--ci',
    '--coverage',
    '--coverageReporters=lcov',
    `--coverageDirectory=${directory}`,
  ],
});

interface NodeTool {
  tool: string;
  /** Whether the project already has what the tool needs to measure coverage. */
  measures(fs: FileSystem): Promise<boolean>;
  args(directory: string): string[];
}

/**
 * A test runner the project depends on, run through pnpm or npm after an install without scripts.
 * yarn is left out: Berry runs the release the repository commits (`yarnPath`).
 */
function nodeCoverage({ tool, measures, args }: NodeTool): CoverageCommand {
  return {
    id: `javascript-${tool}`,
    applies: async (facts, fs) =>
      managerOf(facts) !== undefined && (await hasDependency(fs, tool)) && (await measures(fs)),
    commands: (directory, facts) => {
      const manager = managerOf(facts) ?? 'npm';
      return [install[manager], exec[manager](tool, args(directory))];
    },
  };
}

type Manager = 'pnpm' | 'npm';

const install: Record<Manager, FixCommand> = {
  pnpm: { command: 'pnpm', args: ['install', '--frozen-lockfile', '--ignore-scripts'] },
  npm: { command: 'npm', args: ['ci', '--ignore-scripts', '--no-audit', '--no-fund'] },
};

const exec: Record<Manager, (tool: string, args: string[]) => FixCommand> = {
  pnpm: (tool, args) => ({ command: 'pnpm', args: ['exec', tool, ...args] }),
  npm: (tool, args) => ({ command: 'npx', args: ['--no-install', tool, ...args] }),
};

function managerOf(facts: RepoFacts): Manager | undefined {
  return (['pnpm', 'npm'] as const).find((manager) => facts.packageManagers.includes(manager));
}
