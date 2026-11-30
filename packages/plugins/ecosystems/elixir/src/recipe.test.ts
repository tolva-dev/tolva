import { matchesGlob } from 'node:path';
import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { mixRecipe } from './recipe.ts';

const facts: RepoFacts = {
  languages: ['elixir'],
  packageManagers: ['mix'],
  testRunners: [],
  ci: [],
};
const withReports =
  'defp deps do\n  [{:junit_formatter, "~> 3.4", only: :test}, {:excoveralls, "~> 0.18", only: :test}]\nend\n';

function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) => Object.keys(files).filter((path) => matchesGlob(path, pattern)),
  };
}

async function render(files: Record<string, string>) {
  const fs = memoryFs(files);
  const steps = await mixRecipe.steps(fs, facts, (action) => `${action}@pinned`);
  return { reports: await mixRecipe.reports(fs), steps: `\n${steps.join('\n')}\n` };
}

describe('mixRecipe', () => {
  it('writes JUnit and lcov with junit_formatter and ExCoveralls', async () => {
    const { reports, steps } = await render({
      'mix.exs': withReports,
      '.tool-versions': 'erlang 27.2\nelixir 1.18.1-otp-27\n',
    });
    expect(reports).toEqual({ junit: 'reports/junit.xml', lcov: 'cover/lcov.info' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: erlef/setup-beam@pinned
              with:
                version-file: .tool-versions
                version-type: strict
            - name: Install
              run: mix deps.get
            - name: Test with JUnit and coverage
              run: MIX_ENV=test mix coveralls.lcov --formatter JUnitFormatter --formatter ExUnit.CLIFormatter
            - name: Collect JUnit
              if: \${{ !cancelled() }}
              run: |
                mkdir -p reports
                find _build/test -name test-junit-report.xml | head -n 1 | xargs -I{} cp {} reports/junit.xml
      "
    `);
  });

  it('runs mix test and says what the reports need without those deps', async () => {
    const { reports, steps } = await render({ 'mix.exs': 'defp deps, do: []\n' });
    expect(reports).toEqual({});
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: erlef/setup-beam@pinned
              with:
                otp-version: '27'
                elixir-version: '1.18'
            - name: Install
              run: mix deps.get
            # Test results: add the junit_formatter dep to mix.exs,
            # then run \`tolva init\` again to pass JUnit to tolva.
            # Coverage: add excoveralls to mix.exs with \`test_coverage: [tool: ExCoveralls]\`,
            # then run \`tolva init\` again to write an lcov report for tolva.
            - name: Test
              run: mix test
      "
    `);
  });
});
