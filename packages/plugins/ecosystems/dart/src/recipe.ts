import {
  ciRun,
  ciScript,
  ciStep,
  filesMention,
  type CiRecipe,
  type FileSystem,
} from '@tolva/plugin';

const setupDart = 'dart-lang/setup-dart';
const setupFlutter = 'subosito/flutter-action';
const json = 'reports/tests.json';
const junit = 'reports/junit.xml';

/** `flutter test` writes lcov itself; the JSON reporter's file becomes JUnit through junitreport. */
export const flutterRecipe: CiRecipe = {
  id: 'flutter',
  applies: async (facts, fs) => facts.packageManagers.includes('pub') && (await usesFlutter(fs)),
  actions: [setupFlutter],
  reports: async () => ({ lcov: 'coverage/lcov.info', junit }),
  steps: async (_fs, _facts, pin) => [
    ...ciStep([`uses: ${pin(setupFlutter)}`, 'with:', '  channel: stable']),
    ...ciRun('Install', 'flutter pub get'),
    ...ciRun('Install junitreport', 'dart pub global activate junitreport'),
    ...ciRun('Test with coverage', `mkdir -p reports && flutter test --coverage ${fileReporter}`),
    ...convertJunit,
  ],
};

/** `dart test` writes a VM coverage profile that the coverage package formats as lcov. */
export const dartRecipe: CiRecipe = {
  id: 'dart',
  applies: async (facts, fs) => facts.packageManagers.includes('pub') && !(await usesFlutter(fs)),
  actions: [setupDart],
  reports: async () => ({ lcov: 'reports/lcov.info', junit }),
  steps: async (_fs, _facts, pin) => [
    ...ciStep([`uses: ${pin(setupDart)}`]),
    ...ciRun('Install', 'dart pub get'),
    ...ciRun(
      'Install coverage and junitreport',
      'dart pub global activate coverage && dart pub global activate junitreport',
    ),
    ...ciRun(
      'Test with coverage',
      `mkdir -p reports && dart test --coverage=coverage ${fileReporter}`,
    ),
    ...ciRun(
      'Convert coverage to lcov',
      'dart pub global run coverage:format_coverage --lcov --in=coverage --out=reports/lcov.info --report-on=lib --packages=.dart_tool/package_config.json',
    ),
    ...convertJunit,
  ],
};

const fileReporter = `--file-reporter json:${json}`;

const convertJunit = ciScript(
  'Convert test results to JUnit',
  [`dart pub global run junitreport:tojunit --input ${json} --output ${junit}`],
  true,
);

async function usesFlutter(fs: FileSystem): Promise<boolean> {
  return filesMention(fs, ['pubspec.yaml'], 'sdk: flutter');
}
