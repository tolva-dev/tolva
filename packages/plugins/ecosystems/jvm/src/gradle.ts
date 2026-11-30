import { ciComment, ciScript, type CiRecipe, type FileSystem } from '@tolva/plugin';
import {
  buildFilesMention,
  collectJunit,
  jacocoToLcov,
  javaSetup,
  junitDirectory,
  lcovPath,
  reportGenerator,
  setupJava,
} from './reports.ts';

type Coverage = 'jacoco' | 'kover' | undefined;

/** Gradle writes JUnit XML for every test task; coverage needs the JaCoCo or Kover plugin. */
export const gradleRecipe: CiRecipe = {
  id: 'jvm-gradle',
  applies: async (facts) => facts.packageManagers.includes('gradle'),
  actions: [setupJava, reportGenerator],
  reports: async (fs) => ({
    junit: junitDirectory,
    ...((await coverageOf(fs)) && { lcov: lcovPath }),
  }),
  steps: async (fs, _facts, pin) => {
    const coverage = await coverageOf(fs);
    return [
      ...(await javaSetup(fs, pin, 'gradle')),
      ...(coverage ? [] : missingCoverage),
      ...ciScript(
        coverage ? 'Test with JUnit and coverage' : 'Test with JUnit',
        testScript[coverage ?? 'none'],
      ),
      ...collectJunit('*/build/test-results/test/TEST-*.xml'),
      ...(coverage ? jacocoToLcov(pin, xmlReports[coverage]) : []),
    ];
  },
};

const missingCoverage = ciComment([
  'Coverage: apply the jacoco plugin (or Kover for Kotlin) in the Gradle build,',
  'then run `tolva init` again to convert its report for tolva.',
]);

/** Gradle leaves the JaCoCo XML report off by default; an init script turns it on everywhere. */
const testScript: Record<NonNullable<Coverage> | 'none', string[]> = {
  jacoco: [
    `cat > "$RUNNER_TEMP/tolva-jacoco.gradle" <<'EOF'`,
    'allprojects {',
    '  tasks.withType(org.gradle.testing.jacoco.tasks.JacocoReport).configureEach {',
    '    reports.xml.required = true',
    '  }',
    '}',
    'EOF',
    './gradlew test jacocoTestReport --init-script "$RUNNER_TEMP/tolva-jacoco.gradle"',
  ],
  kover: ['./gradlew test koverXmlReport'],
  none: ['./gradlew test'],
};

const xmlReports: Record<NonNullable<Coverage>, string> = {
  jacoco: '**/build/reports/jacoco/test/jacocoTestReport.xml',
  kover: '**/build/reports/kover/report.xml',
};

const buildFiles = ['**/*.gradle', '**/*.gradle.kts', 'gradle/libs.versions.toml'];

async function coverageOf(fs: FileSystem): Promise<Coverage> {
  if (await buildFilesMention(fs, buildFiles, 'kover')) return 'kover';
  return (await buildFilesMention(fs, buildFiles, 'jacoco')) ? 'jacoco' : undefined;
}
