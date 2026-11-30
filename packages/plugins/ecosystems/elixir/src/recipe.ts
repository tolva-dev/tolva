import {
  ciComment,
  ciRun,
  ciScript,
  ciStep,
  filesMention,
  type CiRecipe,
  type FileSystem,
} from '@tolva/plugin';

const setupBeam = 'erlef/setup-beam';
const junit = 'reports/junit.xml';
const lcov = 'cover/lcov.info';

/** ExUnit with the reports the project's deps can write: junit_formatter and ExCoveralls. */
export const mixRecipe: CiRecipe = {
  id: 'elixir-mix',
  applies: async (facts) => facts.packageManagers.includes('mix'),
  actions: [setupBeam],
  reports: async (fs) => ({
    ...((await hasDep(fs, 'junit_formatter')) && { junit }),
    ...((await hasDep(fs, 'excoveralls')) && { lcov }),
  }),
  steps: async (fs, _facts, pin) => {
    const formatter = await hasDep(fs, 'junit_formatter');
    const coverage = await hasDep(fs, 'excoveralls');
    return [
      ...ciStep([`uses: ${pin(setupBeam)}`, 'with:', ...(await beamVersions(fs))]),
      ...ciRun('Install', 'mix deps.get'),
      ...(formatter ? [] : missingJunit),
      ...(coverage ? [] : missingCoverage),
      ...ciRun(testName(formatter, coverage), testCommand(formatter, coverage)),
      ...(formatter ? collectJunit : []),
    ];
  },
};

const formatterFlags = ' --formatter JUnitFormatter --formatter ExUnit.CLIFormatter';

const collectJunit = ciScript(
  'Collect JUnit',
  [
    'mkdir -p reports',
    `find _build/test -name test-junit-report.xml | head -n 1 | xargs -I{} cp {} ${junit}`,
  ],
  true,
);

const missingJunit = ciComment([
  'Test results: add the junit_formatter dep to mix.exs,',
  'then run `tolva init` again to pass JUnit to tolva.',
]);

const missingCoverage = ciComment([
  'Coverage: add excoveralls to mix.exs with `test_coverage: [tool: ExCoveralls]`,',
  'then run `tolva init` again to write an lcov report for tolva.',
]);

function testCommand(formatter: boolean, coverage: boolean): string {
  const flags = formatter ? formatterFlags : '';
  return coverage ? `MIX_ENV=test mix coveralls.lcov${flags}` : `mix test${flags}`;
}

function testName(formatter: boolean, coverage: boolean): string {
  const reports = [formatter && 'JUnit', coverage && 'coverage'].filter(Boolean);
  return reports.length > 0 ? `Test with ${reports.join(' and ')}` : 'Test';
}

/** setup-beam reads Erlang/OTP and Elixir from .tool-versions when it names them. */
async function beamVersions(fs: FileSystem): Promise<string[]> {
  return (await filesMention(fs, ['.tool-versions'], 'elixir'))
    ? ['  version-file: .tool-versions', '  version-type: strict']
    : ["  otp-version: '27'", "  elixir-version: '1.18'"];
}

async function hasDep(fs: FileSystem, name: string): Promise<boolean> {
  return filesMention(fs, ['mix.exs'], `:${name}`);
}
