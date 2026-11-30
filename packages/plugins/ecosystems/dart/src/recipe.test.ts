import { matchesGlob } from 'node:path';
import type { CiRecipe, FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { dartRecipe, flutterRecipe } from './recipe.ts';

const facts: RepoFacts = {
  languages: ['dart'],
  packageManagers: ['pub'],
  testRunners: [],
  ci: [],
};
const dartPackage = { 'pubspec.yaml': 'name: x\ndev_dependencies:\n  test: ^1.25.0\n' };
const flutterApp = {
  'pubspec.yaml': 'name: x\ndependencies:\n  flutter:\n    sdk: flutter\n',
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

describe('Dart recipes', () => {
  it.each([
    ['a Dart package', dartPackage, [false, true]],
    ['a Flutter app', flutterApp, [true, false]],
  ])('picks one recipe for %s', async (_name, files, expected) => {
    const applies = [flutterRecipe, dartRecipe].map((recipe) =>
      recipe.applies(facts, memoryFs(files)),
    );
    expect(await Promise.all(applies)).toEqual(expected);
  });

  it('tests a Dart package and formats its coverage as lcov', async () => {
    const { reports, steps } = await render(dartRecipe, dartPackage);
    expect(reports).toEqual({ lcov: 'reports/lcov.info', junit: 'reports/junit.xml' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: dart-lang/setup-dart@pinned
            - name: Install
              run: dart pub get
            - name: Install coverage and junitreport
              run: dart pub global activate coverage && dart pub global activate junitreport
            - name: Test with coverage
              run: mkdir -p reports && dart test --coverage=coverage --file-reporter json:reports/tests.json
            - name: Convert coverage to lcov
              run: dart pub global run coverage:format_coverage --lcov --in=coverage --out=reports/lcov.info --report-on=lib --packages=.dart_tool/package_config.json
            - name: Convert test results to JUnit
              if: \${{ !cancelled() }}
              run: |
                dart pub global run junitreport:tojunit --input reports/tests.json --output reports/junit.xml
      "
    `);
  });

  it('tests a Flutter app with the lcov flutter test writes', async () => {
    const { reports, steps } = await render(flutterRecipe, flutterApp);
    expect(reports).toEqual({ lcov: 'coverage/lcov.info', junit: 'reports/junit.xml' });
    expect(steps).toMatchInlineSnapshot(`
      "
            - uses: subosito/flutter-action@pinned
              with:
                channel: stable
            - name: Install
              run: flutter pub get
            - name: Install junitreport
              run: dart pub global activate junitreport
            - name: Test with coverage
              run: mkdir -p reports && flutter test --coverage --file-reporter json:reports/tests.json
            - name: Convert test results to JUnit
              if: \${{ !cancelled() }}
              run: |
                dart pub global run junitreport:tojunit --input reports/tests.json --output reports/junit.xml
      "
    `);
  });
});
