import { matchesGlob } from 'node:path';
import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { rspecRecipe } from './recipe.ts';

const facts: RepoFacts = {
  languages: ['ruby'],
  packageManagers: ['bundler'],
  testRunners: ['rspec'],
  ci: [],
};

function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) => Object.keys(files).filter((path) => matchesGlob(path, pattern)),
  };
}

async function render(files: Record<string, string>) {
  const fs = memoryFs(files);
  const steps = await rspecRecipe.steps(fs, facts, (action) => `${action}@pinned`);
  return { reports: await rspecRecipe.reports(fs), steps: `\n${steps.join('\n')}\n` };
}

describe('rspecRecipe', () => {
  it('applies to RSpec projects only', async () => {
    const noRunner = { ...facts, testRunners: [] };
    const rails = memoryFs({ Gemfile: "gem 'rspec-rails'" });
    expect(await rspecRecipe.applies(noRunner, rails)).toBe(true);
    expect(await rspecRecipe.applies(noRunner, memoryFs({ Gemfile: "gem 'minitest'" }))).toBe(
      false,
    );
  });

  it('writes JUnit and reads the simplecov-cobertura report where it lands', async () => {
    const { reports, steps } = await render({
      Gemfile: "gem 'rspec_junit_formatter'\ngem 'simplecov-cobertura'",
      '.ruby-version': '3.4.7\n',
    });
    expect(reports).toEqual({ junit: 'reports/junit.xml', lcov: 'coverage/coverage.xml' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: ruby/setup-ruby@pinned
              with:
                bundler-cache: true
            # Coverage is written only when spec/spec_helper.rb starts SimpleCov with its formatter.
            - name: Test with JUnit and coverage
              run: bundle exec rspec --format progress --format RspecJunitFormatter --out reports/junit.xml
      "
    `);
  });

  it('collects the simplecov-lcov report, and says what JUnit needs', async () => {
    const { reports, steps } = await render({ 'Gemfile.lock': '    simplecov-lcov (0.9.0)' });
    expect(reports).toEqual({ lcov: 'reports/lcov.info' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: ruby/setup-ruby@pinned
              with:
                ruby-version: '3.4'
                bundler-cache: true
            # Test results: add the rspec_junit_formatter gem to the Gemfile,
            # then run \`tolva init\` again to pass JUnit to tolva.
            # Coverage is written only when spec/spec_helper.rb starts SimpleCov with its formatter.
            - name: Test with coverage
              run: bundle exec rspec
            - name: Collect coverage
              if: \${{ !cancelled() }}
              run: |
                mkdir -p reports
                find coverage \\( -name '*.lcov' -o -name lcov.info \\) | head -n 1 | xargs -I{} cp {} reports/lcov.info
      "
    `);
  });

  it('says what both reports need when the gems are missing', async () => {
    const { reports, steps } = await render({ Gemfile: "gem 'rspec'" });
    expect(reports).toEqual({});
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: ruby/setup-ruby@pinned
              with:
                ruby-version: '3.4'
                bundler-cache: true
            # Test results: add the rspec_junit_formatter gem to the Gemfile,
            # then run \`tolva init\` again to pass JUnit to tolva.
            # Coverage: add simplecov with simplecov-cobertura (or simplecov-lcov), start it with that
            # formatter in spec/spec_helper.rb, then run \`tolva init\` again.
            - name: Test
              run: bundle exec rspec
      "
    `);
  });
});
