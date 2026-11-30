import { ciComment, ciRun, type CiRecipe, type FileSystem } from '@tolva/plugin';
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

/** Surefire writes JUnit XML by default; coverage needs jacoco-maven-plugin in the build. */
export const mavenRecipe: CiRecipe = {
  id: 'jvm-maven',
  applies: async (facts) => facts.packageManagers.includes('maven'),
  actions: [setupJava, reportGenerator],
  reports: async (fs) => ({
    junit: junitDirectory,
    ...((await usesJacoco(fs)) && { lcov: lcovPath }),
  }),
  steps: async (fs, _facts, pin) => {
    const jacoco = await usesJacoco(fs);
    const maven = (await fs.read('mvnw')) !== undefined ? './mvnw' : 'mvn';
    const report = jacoco ? ' org.jacoco:jacoco-maven-plugin:report' : '';
    return [
      ...(await javaSetup(fs, pin, 'maven')),
      ...(jacoco ? jacocoAgent : missingCoverage),
      ...ciRun(
        jacoco ? 'Test with JUnit and coverage' : 'Test with JUnit',
        `${maven} --batch-mode verify${report}`,
      ),
      ...collectJunit('*/target/surefire-reports/TEST-*.xml'),
      ...(jacoco ? jacocoToLcov(pin, '**/target/site/jacoco/jacoco.xml') : []),
    ];
  },
};

const jacocoAgent = ciComment([
  'Coverage needs the prepare-agent goal of jacoco-maven-plugin bound in pom.xml.',
]);

const missingCoverage = ciComment([
  'Coverage: add jacoco-maven-plugin with the prepare-agent goal to pom.xml,',
  'then run `tolva init` again to convert its report for tolva.',
]);

async function usesJacoco(fs: FileSystem): Promise<boolean> {
  return buildFilesMention(fs, ['**/pom.xml'], 'jacoco-maven-plugin');
}
