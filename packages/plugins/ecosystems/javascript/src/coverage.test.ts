import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { jestCoverageCommand, vitestCoverageCommand } from './coverage.ts';

const factsWith = (...packageManagers: string[]): RepoFacts => ({
  languages: ['javascript'],
  packageManagers,
  testRunners: [],
  ci: [],
});

const manifest = (devDependencies: Record<string, string>): FileSystem => ({
  read: async (path) => (path === 'package.json' ? JSON.stringify({ devDependencies }) : undefined),
  glob: async () => [],
});

const withCoverage = manifest({ vitest: '4.0.0', '@vitest/coverage-v8': '4.0.0' });
const coverageFlags = [
  'run',
  '--coverage.enabled',
  '--coverage.reporter=lcov',
  '--coverage.reportsDirectory=/tmp/out',
];

describe('vitest coverage command', () => {
  it.each([
    ['pnpm with vitest coverage', factsWith('pnpm'), withCoverage, true],
    ['npm with vitest coverage', factsWith('npm'), withCoverage, true],
    ['yarn only', factsWith('yarn'), withCoverage, false],
    ['no coverage provider', factsWith('pnpm'), manifest({ vitest: '4.0.0' }), false],
  ])('applies to %s: %s', async (_, facts, fs, applies) => {
    expect(await vitestCoverageCommand.applies(facts, fs)).toBe(applies);
  });

  it.each([
    [
      'pnpm',
      [
        { command: 'pnpm', args: ['install', '--frozen-lockfile', '--ignore-scripts'] },
        { command: 'pnpm', args: ['exec', 'vitest', ...coverageFlags] },
      ],
    ],
    [
      'npm',
      [
        { command: 'npm', args: ['ci', '--ignore-scripts', '--no-audit', '--no-fund'] },
        { command: 'npx', args: ['--no-install', 'vitest', ...coverageFlags] },
      ],
    ],
  ])('installs without scripts and writes lcov with %s', (manager, commands) => {
    expect(vitestCoverageCommand.commands('/tmp/out', factsWith(manager))).toEqual(commands);
  });
});

describe('jest coverage command', () => {
  it.each([
    ['pnpm with jest', factsWith('pnpm'), manifest({ jest: '30.0.0' }), true],
    ['yarn only', factsWith('yarn'), manifest({ jest: '30.0.0' }), false],
    ['no jest', factsWith('npm'), withCoverage, false],
  ])('applies to %s', async (_, facts, fs, applies) => {
    expect(await jestCoverageCommand.applies(facts, fs)).toBe(applies);
  });

  it('runs jest in CI mode with lcov written into the directory', () => {
    expect(jestCoverageCommand.commands('/tmp/out', factsWith('npm'))).toEqual([
      { command: 'npm', args: ['ci', '--ignore-scripts', '--no-audit', '--no-fund'] },
      {
        command: 'npx',
        args: [
          '--no-install',
          'jest',
          '--ci',
          '--coverage',
          '--coverageReporters=lcov',
          '--coverageDirectory=/tmp/out',
        ],
      },
    ]);
  });
});
