import { matchesGlob } from 'node:path';
import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { phpunitRecipe } from './recipe.ts';

const facts: RepoFacts = {
  languages: ['php'],
  packageManagers: ['composer'],
  testRunners: [],
  ci: [],
};
const composer = { 'composer.json': '{"require-dev": {"phpunit/phpunit": "^11"}}' };

function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) => Object.keys(files).filter((path) => matchesGlob(path, pattern)),
  };
}

async function render(files: Record<string, string>) {
  const fs = memoryFs(files);
  const steps = await phpunitRecipe.steps(fs, facts, (action) => `${action}@pinned`);
  return { reports: await phpunitRecipe.reports(fs), steps: `\n${steps.join('\n')}\n` };
}

describe('phpunitRecipe', () => {
  it('applies only when composer.json requires PHPUnit', async () => {
    expect(await phpunitRecipe.applies(facts, memoryFs(composer))).toBe(true);
    expect(await phpunitRecipe.applies(facts, memoryFs({ 'composer.json': '{}' }))).toBe(false);
  });

  it('writes JUnit and Cobertura when phpunit.xml names the source', async () => {
    const { reports, steps } = await render({
      ...composer,
      'phpunit.xml.dist':
        '<phpunit><source><include><directory>src</directory></include></source></phpunit>',
      '.php-version': '8.3\n',
    });
    expect(reports).toEqual({ junit: 'reports/junit.xml', lcov: 'reports/cobertura.xml' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: shivammathur/setup-php@pinned
              with:
                php-version-file: .php-version
                coverage: pcov
            - name: Install
              run: composer install --no-interaction --no-progress
            # --coverage-cobertura needs PHPUnit 9.4 or later.
            - name: Test with JUnit and coverage
              run: mkdir -p reports && vendor/bin/phpunit --log-junit reports/junit.xml --coverage-cobertura reports/cobertura.xml
      "
    `);
  });

  it('writes JUnit only and says what coverage needs without a source filter', async () => {
    const { reports, steps } = await render({ ...composer, 'phpunit.xml': '<phpunit/>' });
    expect(reports).toEqual({ junit: 'reports/junit.xml' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: shivammathur/setup-php@pinned
              with:
                php-version: '8.4'
                coverage: none
            - name: Install
              run: composer install --no-interaction --no-progress
            # Coverage: add a <source> filter (<coverage> before PHPUnit 10) to phpunit.xml,
            # then run \`tolva init\` again to write a Cobertura report for tolva.
            - name: Test with JUnit
              run: mkdir -p reports && vendor/bin/phpunit --log-junit reports/junit.xml
      "
    `);
  });
});
