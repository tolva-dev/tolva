import { matchesGlob } from 'node:path';
import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { sbtRecipe } from './sbt.ts';

const facts: RepoFacts = {
  languages: ['scala'],
  packageManagers: ['sbt'],
  testRunners: [],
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
  const steps = await sbtRecipe.steps(fs, facts, (action) => `${action}@pinned`);
  return { reports: await sbtRecipe.reports(fs), steps: `\n${steps.join('\n')}\n` };
}

describe('sbtRecipe', () => {
  it('runs scoverage and collects JUnit and the aggregate Cobertura report', async () => {
    const { reports, steps } = await render({
      'build.sbt': '',
      'project/plugins.sbt': 'addSbtPlugin("org.scoverage" % "sbt-scoverage" % "2.4.4")\n',
      '.java-version': '21\n',
    });
    expect(reports).toEqual({ junit: 'reports/junit', lcov: 'reports/cobertura.xml' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: actions/setup-java@pinned
              with:
                distribution: temurin
                java-version-file: .java-version
                cache: sbt
            - uses: sbt/setup-sbt@pinned
            - name: Test with JUnit and coverage
              run: sbt coverage test coverageReport coverageAggregate
            - name: Collect JUnit
              if: \${{ !cancelled() }}
              run: |
                mkdir -p reports/junit
                find . -path '*/target/test-reports/*.xml' -exec cp {} reports/junit/ \\;
            - name: Collect coverage
              if: \${{ !cancelled() }}
              run: |
                report=$(ls target/scala-*/coverage-report/cobertura.xml 2>/dev/null | head -n 1)
                report=\${report:-$(find . -path '*/target/scala-*/coverage-report/cobertura.xml' | head -n 1)}
                cp "$report" reports/cobertura.xml
      "
    `);
  });

  it('runs sbt test and says what coverage needs without sbt-scoverage', async () => {
    const { reports, steps } = await render({ 'build.sbt': '' });
    expect(reports).toEqual({ junit: 'reports/junit' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: actions/setup-java@pinned
              with:
                distribution: temurin
                java-version: '21'
                cache: sbt
            - uses: sbt/setup-sbt@pinned
            # Coverage: add sbt-scoverage to project/plugins.sbt,
            # then run \`tolva init\` again to pass its Cobertura report to tolva.
            - name: Test with JUnit
              run: sbt test
            - name: Collect JUnit
              if: \${{ !cancelled() }}
              run: |
                mkdir -p reports/junit
                find . -path '*/target/test-reports/*.xml' -exec cp {} reports/junit/ \\;
      "
    `);
  });
});
