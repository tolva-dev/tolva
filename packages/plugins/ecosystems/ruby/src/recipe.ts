import {
  ciComment,
  ciRun,
  ciScript,
  ciStep,
  filesMention,
  type CiRecipe,
  type FileSystem,
} from '@tolva/plugin';
import { licenseListing } from './licenses.ts';

const setupRuby = 'ruby/setup-ruby';
const gemfiles = ['Gemfile', 'Gemfile.lock'];
const junit = 'reports/junit.xml';
/** Where simplecov-cobertura writes by default, and where the lcov report is copied to. */
const coverageFiles = { cobertura: 'coverage/coverage.xml', lcov: 'reports/lcov.info' };

type Coverage = keyof typeof coverageFiles | undefined;

/** RSpec with the reports the project's gems can write: rspec_junit_formatter and a simplecov formatter. */
export const rspecRecipe: CiRecipe = {
  id: 'ruby-rspec',
  applies: async (facts, fs) =>
    facts.languages.includes('ruby') &&
    (facts.testRunners.includes('rspec') || (await filesMention(fs, gemfiles, 'rspec'))),
  actions: [setupRuby],
  reports: async (fs) => {
    const coverage = await coverageOf(fs);
    return {
      ...((await hasJunitFormatter(fs)) && { junit }),
      ...(coverage && { lcov: coverageFiles[coverage] }),
    };
  },
  licenses: licenseListing,
  steps: async (fs, _facts, pin) => {
    const coverage = await coverageOf(fs);
    const formatter = await hasJunitFormatter(fs);
    return [
      ...ciStep([
        `uses: ${pin(setupRuby)}`,
        'with:',
        ...(await rubyVersion(fs)),
        '  bundler-cache: true',
      ]),
      ...(formatter ? [] : missingJunit),
      ...(coverage ? formatterNote : missingCoverage),
      ...ciRun(testName(formatter, coverage), `bundle exec rspec${formatter ? junitFlags : ''}`),
      ...(coverage === 'lcov' ? collectLcov : []),
    ];
  },
};

const junitFlags = ` --format progress --format RspecJunitFormatter --out ${junit}`;

const collectLcov = ciScript(
  'Collect coverage',
  [
    'mkdir -p reports',
    "find coverage \\( -name '*.lcov' -o -name lcov.info \\) | head -n 1 | xargs -I{} cp {} reports/lcov.info",
  ],
  true,
);

const formatterNote = ciComment([
  'Coverage is written only when spec/spec_helper.rb starts SimpleCov with its formatter.',
]);

const missingJunit = ciComment([
  'Test results: add the rspec_junit_formatter gem to the Gemfile,',
  'then run `tolva init` again to pass JUnit to tolva.',
]);

const missingCoverage = ciComment([
  'Coverage: add simplecov with simplecov-cobertura (or simplecov-lcov), start it with that',
  'formatter in spec/spec_helper.rb, then run `tolva init` again.',
]);

function testName(formatter: boolean, coverage: Coverage): string {
  const reports = [formatter && 'JUnit', coverage && 'coverage'].filter(Boolean);
  return reports.length > 0 ? `Test with ${reports.join(' and ')}` : 'Test';
}

/** setup-ruby reads .ruby-version and .tool-versions itself. */
async function rubyVersion(fs: FileSystem): Promise<string[]> {
  const files = await Promise.all(['.ruby-version', '.tool-versions'].map((path) => fs.read(path)));
  return files.some((text) => text !== undefined) ? [] : ["  ruby-version: '3.4'"];
}

async function hasJunitFormatter(fs: FileSystem): Promise<boolean> {
  return filesMention(fs, gemfiles, 'rspec_junit_formatter');
}

export async function coverageOf(fs: FileSystem): Promise<Coverage> {
  if (await filesMention(fs, gemfiles, 'simplecov-cobertura')) return 'cobertura';
  return (await filesMention(fs, gemfiles, 'simplecov-lcov')) ? 'lcov' : undefined;
}
