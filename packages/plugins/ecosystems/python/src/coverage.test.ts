import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { pytestCoverageCommand } from './coverage.ts';

const facts = (...packageManagers: string[]): RepoFacts => ({
  languages: ['python'],
  packageManagers,
  testRunners: [],
  ci: [],
});

const files = (contents: Record<string, string>): FileSystem => ({
  read: async (path) => contents[path],
  glob: async () => [],
});

const pytestArgs = ['-m', 'pytest', '--cov', '--cov-report=lcov:/tmp/out/lcov.info'];

describe('pytest coverage command', () => {
  it.each([
    ['pytest-cov in pyproject.toml', { 'pyproject.toml': 'dev = ["pytest-cov>=6"]' }, true],
    ['pytest-cov in requirements-dev.txt', { 'requirements-dev.txt': 'pytest-cov\n' }, true],
    ['pytest without pytest-cov', { 'requirements.txt': 'pytest\n' }, false],
  ])('applies with %s: %s', async (_, contents, applies) => {
    expect(await pytestCoverageCommand.applies(facts('pip'), files(contents))).toBe(applies);
  });

  it.each([
    ['pip', [{ command: 'python', args: pytestArgs }]],
    ['uv', [{ command: 'uv', args: ['run', '--frozen', 'python', ...pytestArgs] }]],
  ])('writes lcov into the directory with %s', (manager, commands) => {
    expect(pytestCoverageCommand.commands('/tmp/out', facts(manager))).toEqual(commands);
  });
});
