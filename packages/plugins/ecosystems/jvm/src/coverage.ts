import type { CoverageCommand, FileSystem } from '@tolva/plugin';
import { buildFilesMention } from './reports.ts';

const initScript = 'tolva-jacoco.gradle';
const gradleBuildFiles = ['**/*.gradle', '**/*.gradle.kts', 'gradle/libs.versions.toml'];

/**
 * The Gradle wrapper's test and JaCoCo report tasks, when the build applies the jacoco plugin; an
 * init script turns the XML report on and writes it into the directory, one file per project.
 */
export const gradleCoverageCommand: CoverageCommand = {
  id: 'jvm-gradle-jacoco',
  applies: async (facts, fs) =>
    facts.packageManagers.includes('gradle') &&
    (await buildFilesMention(fs, gradleBuildFiles, 'jacoco')),
  files: (directory) => ({ [initScript]: jacocoInitScript(directory) }),
  commands: (directory) => [
    {
      command: './gradlew',
      args: ['test', 'jacocoTestReport', '--init-script', `${directory}/${initScript}`],
    },
  ],
};

/** Maven through its wrapper when the repository has one; reports stay in each module's target. */
export const mavenWrapperCoverageCommand = mavenCoverage(
  'jvm-maven-wrapper-jacoco',
  './mvnw',
  true,
);
export const mavenCoverageCommand = mavenCoverage('jvm-maven-jacoco', 'mvn', false);

/** jacoco-maven-plugin's report goal after the tests; its prepare-agent goal is bound in pom.xml. */
function mavenCoverage(id: string, maven: string, wrapper: boolean): CoverageCommand {
  return {
    id,
    applies: async (facts, fs) =>
      facts.packageManagers.includes('maven') &&
      (await hasWrapper(fs)) === wrapper &&
      (await buildFilesMention(fs, ['**/pom.xml'], 'jacoco-maven-plugin')),
    commands: () => [
      { command: maven, args: ['--batch-mode', 'test', 'org.jacoco:jacoco-maven-plugin:report'] },
    ],
    reports: ['**/target/site/jacoco/jacoco.xml'],
  };
}

function jacocoInitScript(directory: string): string {
  return [
    'allprojects {',
    '  tasks.withType(org.gradle.testing.jacoco.tasks.JacocoReport).configureEach {',
    '    reports.xml.required.set(true)',
    `    reports.xml.outputLocation.set(new File(${JSON.stringify(directory)}, "\${project.path.replace(':', '_')}-\${name}.xml"))`,
    '  }',
    '}',
    '',
  ].join('\n');
}

async function hasWrapper(fs: FileSystem): Promise<boolean> {
  return (await fs.read('mvnw')) !== undefined;
}
