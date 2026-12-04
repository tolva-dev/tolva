import { ciComment, ciRun, ciScript, ciStep, type CiRecipe, type FileSystem } from '@tolva/plugin';
import { buildFilesMention, collectJunit, junitDirectory, setupJava } from './reports.ts';

const setupSbt = 'sbt/setup-sbt';
const cobertura = 'reports/cobertura.xml';
const pluginFiles = ['project/*.sbt'];

/** sbt writes JUnit XML for every test task; coverage needs the sbt-scoverage plugin. */
export const sbtRecipe: CiRecipe = {
  id: 'scala-sbt',
  applies: async (facts) => facts.packageManagers.includes('sbt'),
  actions: [setupJava, setupSbt],
  reports: async (fs) => ({
    junit: junitDirectory,
    ...((await usesScoverage(fs)) && { lcov: cobertura }),
  }),
  steps: async (fs, _facts, pin) => {
    const coverage = await usesScoverage(fs);
    return [
      ...(await setup(fs, pin)),
      ...(coverage ? [] : missingCoverage),
      ...ciRun(
        coverage ? 'Test with JUnit and coverage' : 'Test with JUnit',
        coverage ? 'sbt coverage test coverageReport coverageAggregate' : 'sbt test',
      ),
      ...collectJunit('*/target/test-reports/*.xml'),
      ...(coverage ? collectCobertura : []),
    ];
  },
};

const missingCoverage = ciComment([
  'Coverage: add sbt-scoverage to project/plugins.sbt,',
  'then run `tolva init` again to pass its Cobertura report to tolva.',
]);

/** The aggregate report at the root when the build has modules, else the one module's report. */
const collectCobertura = ciScript(
  'Collect coverage',
  [
    'report=$(ls target/scala-*/coverage-report/cobertura.xml 2>/dev/null | head -n 1)',
    "report=${report:-$(find . -path '*/target/scala-*/coverage-report/cobertura.xml' | head -n 1)}",
    `cp "$report" ${cobertura}`,
  ],
  true,
);

async function setup(fs: FileSystem, pin: (action: string) => string): Promise<string[]> {
  const versionFile = (await fs.read('.java-version')) !== undefined;
  return [
    ...ciStep([
      `uses: ${pin(setupJava)}`,
      'with:',
      '  distribution: temurin',
      versionFile ? '  java-version-file: .java-version' : "  java-version: '21'",
      '  cache: sbt',
    ]),
    ...ciStep([`uses: ${pin(setupSbt)}`]),
  ];
}

async function usesScoverage(fs: FileSystem): Promise<boolean> {
  return buildFilesMention(fs, pluginFiles, 'sbt-scoverage');
}
