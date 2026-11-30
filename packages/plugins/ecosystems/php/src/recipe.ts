import {
  ciComment,
  ciRun,
  ciStep,
  filesMention,
  type CiRecipe,
  type FileSystem,
} from '@tolva/plugin';

const setupPhp = 'shivammathur/setup-php';
const phpunitConfigs = ['phpunit.xml', 'phpunit.xml.dist', 'phpunit.dist.xml'];
const junit = 'reports/junit.xml';
const cobertura = 'reports/cobertura.xml';

/** PHPUnit writes JUnit always and Cobertura when its configuration names the source to measure. */
export const phpunitRecipe: CiRecipe = {
  id: 'php-phpunit',
  applies: async (facts, fs) =>
    facts.languages.includes('php') &&
    (await filesMention(fs, ['composer.json'], 'phpunit/phpunit')),
  actions: [setupPhp],
  reports: async (fs) => ({ junit, ...((await measuresSource(fs)) && { lcov: cobertura }) }),
  steps: async (fs, _facts, pin) => {
    const coverage = await measuresSource(fs);
    const versionFile = (await fs.read('.php-version')) !== undefined;
    return [
      ...ciStep([
        `uses: ${pin(setupPhp)}`,
        'with:',
        versionFile ? '  php-version-file: .php-version' : "  php-version: '8.4'",
        `  coverage: ${coverage ? 'pcov' : 'none'}`,
      ]),
      ...ciRun('Install', 'composer install --no-interaction --no-progress'),
      ...(coverage ? coberturaNote : missingCoverage),
      ...ciRun(
        coverage ? 'Test with JUnit and coverage' : 'Test with JUnit',
        `mkdir -p reports && vendor/bin/phpunit --log-junit ${junit}${coverage ? ` --coverage-cobertura ${cobertura}` : ''}`,
      ),
    ];
  },
};

const coberturaNote = ciComment(['--coverage-cobertura needs PHPUnit 9.4 or later.']);

const missingCoverage = ciComment([
  'Coverage: add a <source> filter (<coverage> before PHPUnit 10) to phpunit.xml,',
  'then run `tolva init` again to write a Cobertura report for tolva.',
]);

/** PHPUnit measures nothing without a source filter in its configuration. */
export async function measuresSource(fs: FileSystem): Promise<boolean> {
  return (
    (await filesMention(fs, phpunitConfigs, '<source')) ||
    (await filesMention(fs, phpunitConfigs, '<coverage'))
  );
}
