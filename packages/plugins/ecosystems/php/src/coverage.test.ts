import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { phpunitCoverageCommand } from './coverage.ts';

const facts: RepoFacts = {
  languages: ['php'],
  packageManagers: ['composer'],
  testRunners: [],
  ci: [],
};

const files = (contents: Record<string, string>): FileSystem => ({
  read: async (path) => contents[path],
  glob: async () => [],
});

const composer = JSON.stringify({ 'require-dev': { 'phpunit/phpunit': '^12.0' } });
const withSource =
  '<phpunit><source><include><directory>src</directory></include></source></phpunit>';

describe('phpunit coverage command', () => {
  it.each([
    [
      'PHPUnit with a source filter',
      { 'composer.json': composer, 'phpunit.xml.dist': withSource },
      true,
    ],
    [
      'PHPUnit without a source filter',
      { 'composer.json': composer, 'phpunit.xml': '<phpunit/>' },
      false,
    ],
    ['no PHPUnit', { 'composer.json': '{}', 'phpunit.xml': withSource }, false],
  ])('applies to %s', async (_, contents, applies) => {
    expect(await phpunitCoverageCommand.applies(facts, files(contents))).toBe(applies);
  });

  it('installs without scripts or plugins, then writes Cobertura into the directory', () => {
    expect(phpunitCoverageCommand.commands('/tmp/out', facts)).toEqual([
      {
        command: 'composer',
        args: ['install', '--no-interaction', '--no-progress', '--no-scripts', '--no-plugins'],
      },
      {
        command: 'php',
        args: [
          '-d',
          'xdebug.mode=coverage',
          'vendor/bin/phpunit',
          '--coverage-cobertura',
          '/tmp/out/cobertura.xml',
        ],
      },
    ]);
  });
});
