import { matchesGlob } from 'node:path';
import type { CiRecipe, FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { gradleRecipe } from './gradle.ts';
import { mavenRecipe } from './maven.ts';

const facts: RepoFacts = {
  languages: ['jvm'],
  packageManagers: ['gradle', 'maven'],
  testRunners: [],
  ci: [],
};

function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) => Object.keys(files).filter((path) => matchesGlob(path, pattern)),
  };
}

async function render(recipe: CiRecipe, files: Record<string, string>) {
  const fs = memoryFs(files);
  const steps = await recipe.steps(fs, facts, (action) => `${action}@pinned`);
  return { reports: await recipe.reports(fs), steps: `\n${steps.join('\n')}\n` };
}

describe('gradleRecipe', () => {
  it('turns on the JaCoCo XML report and converts it to lcov with repository paths', async () => {
    const { reports, steps } = await render(gradleRecipe, {
      'app/build.gradle.kts': 'plugins { jacoco }',
      '.java-version': '21\n',
    });
    expect(reports).toEqual({ junit: 'reports/junit', lcov: 'reports/lcov.info' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: actions/setup-java@pinned
              with:
                distribution: temurin
                java-version-file: .java-version
                cache: gradle
            - name: Test with JUnit and coverage
              run: |
                cat > "$RUNNER_TEMP/tolva-jacoco.gradle" <<'EOF'
                allprojects {
                  tasks.withType(org.gradle.testing.jacoco.tasks.JacocoReport).configureEach {
                    reports.xml.required = true
                  }
                }
                EOF
                ./gradlew test jacocoTestReport --init-script "$RUNNER_TEMP/tolva-jacoco.gradle"
            - name: Collect JUnit
              if: \${{ !cancelled() }}
              run: |
                mkdir -p reports/junit
                find . -path '*/build/test-results/test/TEST-*.xml' -exec cp {} reports/junit/ \\;
            - name: Find source directories
              id: sources
              if: \${{ !cancelled() }}
              run: |
                dirs=$(find "$PWD" -type d \\( -path '*/src/main/java' -o -path '*/src/main/kotlin' \\) -not -path '*/build/*' | paste -sd ';' -)
                echo "dirs=$dirs" >> "$GITHUB_OUTPUT"
            - name: Convert JaCoCo coverage to lcov
              if: \${{ !cancelled() }}
              uses: danielpalme/ReportGenerator-GitHub-Action@pinned
              with:
                reports: '**/build/reports/jacoco/test/jacocoTestReport.xml'
                sourcedirs: \${{ steps.sources.outputs.dirs }}
                targetdir: reports
                reporttypes: lcov
      "
    `);
  });

  it('reads Kover XML when the build applies Kover', async () => {
    const { steps } = await render(gradleRecipe, {
      'gradle/libs.versions.toml': 'kover = { id = "org.jetbrains.kotlinx.kover" }',
    });
    expect(steps).toContain('./gradlew test koverXmlReport');
    expect(steps).toContain("reports: '**/build/reports/kover/report.xml'");
  });

  it('writes JUnit only and says what coverage needs without a coverage plugin', async () => {
    const { reports, steps } = await render(gradleRecipe, {
      'build.gradle': "plugins { id 'java' }",
    });
    expect(reports).toEqual({ junit: 'reports/junit' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: actions/setup-java@pinned
              with:
                distribution: temurin
                java-version: '21'
                cache: gradle
            # Coverage: apply the jacoco plugin (or Kover for Kotlin) in the Gradle build,
            # then run \`tolva init\` again to convert its report for tolva.
            - name: Test with JUnit
              run: |
                ./gradlew test
            - name: Collect JUnit
              if: \${{ !cancelled() }}
              run: |
                mkdir -p reports/junit
                find . -path '*/build/test-results/test/TEST-*.xml' -exec cp {} reports/junit/ \\;
      "
    `);
  });

  it('applies to repositories with the Gradle wrapper', async () => {
    const mavenOnly = { ...facts, packageManagers: ['maven'] };
    expect(await gradleRecipe.applies(mavenOnly, memoryFs({}))).toBe(false);
    expect(await gradleRecipe.applies(facts, memoryFs({}))).toBe(true);
  });
});

describe('mavenRecipe', () => {
  it('runs the JaCoCo report goal through the wrapper and converts the report', async () => {
    const { reports, steps } = await render(mavenRecipe, {
      'pom.xml': '<artifactId>jacoco-maven-plugin</artifactId>',
      mvnw: '',
    });
    expect(reports).toEqual({ junit: 'reports/junit', lcov: 'reports/lcov.info' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: actions/setup-java@pinned
              with:
                distribution: temurin
                java-version: '21'
                cache: maven
            # Coverage needs the prepare-agent goal of jacoco-maven-plugin bound in pom.xml.
            - name: Test with JUnit and coverage
              run: ./mvnw --batch-mode verify org.jacoco:jacoco-maven-plugin:report
            - name: Collect JUnit
              if: \${{ !cancelled() }}
              run: |
                mkdir -p reports/junit
                find . -path '*/target/surefire-reports/TEST-*.xml' -exec cp {} reports/junit/ \\;
            - name: Find source directories
              id: sources
              if: \${{ !cancelled() }}
              run: |
                dirs=$(find "$PWD" -type d \\( -path '*/src/main/java' -o -path '*/src/main/kotlin' \\) -not -path '*/build/*' | paste -sd ';' -)
                echo "dirs=$dirs" >> "$GITHUB_OUTPUT"
            - name: Convert JaCoCo coverage to lcov
              if: \${{ !cancelled() }}
              uses: danielpalme/ReportGenerator-GitHub-Action@pinned
              with:
                reports: '**/target/site/jacoco/jacoco.xml'
                sourcedirs: \${{ steps.sources.outputs.dirs }}
                targetdir: reports
                reporttypes: lcov
      "
    `);
  });

  it('writes surefire JUnit only and says what coverage needs without JaCoCo', async () => {
    const { reports, steps } = await render(mavenRecipe, { 'pom.xml': '<project/>' });
    expect(reports).toEqual({ junit: 'reports/junit' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: actions/setup-java@pinned
              with:
                distribution: temurin
                java-version: '21'
                cache: maven
            # Coverage: add jacoco-maven-plugin with the prepare-agent goal to pom.xml,
            # then run \`tolva init\` again to convert its report for tolva.
            - name: Test with JUnit
              run: mvn --batch-mode verify
            - name: Collect JUnit
              if: \${{ !cancelled() }}
              run: |
                mkdir -p reports/junit
                find . -path '*/target/surefire-reports/TEST-*.xml' -exec cp {} reports/junit/ \\;
      "
    `);
  });
});
