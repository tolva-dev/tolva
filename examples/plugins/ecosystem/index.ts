// An ecosystem: everything tolva knows about one language, here Dart with pub. Every part is
// optional; tolva reads each part from every registered ecosystem.
import {
  ciRun,
  ciStep,
  definePlugin,
  filesMention,
  minorLine,
  type CiRecipe,
  type CoverageCommand,
  type Ecosystem,
  type Locked,
  type PackageManagerCommands,
  type RuntimeSpec,
} from '@tolva/plugin';
import { pubUpdates } from './updates.ts';

const dartRuntime: RuntimeSpec = {
  id: 'dart',
  files: [{ path: 'pubspec.yaml', read: (text) => /sdk:\s*['"]?\^?([\d.]+)/.exec(text)?.[1] }],
  setupKey: 'sdk:',
  images: ['dart'],
  tools: ['dart'],
  lineOf: minorLine,
  // Release lines by end-of-life date, from the language's support policy; missing lines are not judged.
  endOfLife: {},
};

const lockedPackage = /^ {2}([\w-]+):\n(?: {4}.*\n)*? {4}version: "([^"]+)"/gm;

function parsePubspecLock(text: string): Locked[] {
  return [...text.matchAll(lockedPackage)].map(([, name = '', version = '']) => ({
    name,
    version,
  }));
}

const pubCommands: PackageManagerCommands = {
  packageManager: 'pub',
  tool: 'dart',
  syncLockfile: () => [{ command: 'dart', args: ['pub', 'get'] }],
  update: ({ name, directory }) => [
    { command: 'dart', args: ['pub', 'upgrade', name, ...(directory ? ['-C', directory] : [])] },
  ],
};

const dartRecipe: CiRecipe = {
  id: 'dart',
  applies: async (facts) => facts.packageManagers.includes('pub'),
  actions: ['dart-lang/setup-dart'],
  reports: async () => ({ lcov: 'coverage/lcov.info' }),
  steps: async (_fs, _facts, pin) => [
    ...ciStep([`uses: ${pin('dart-lang/setup-dart')}`]),
    ...ciRun('Install dependencies', 'dart pub get'),
    ...ciRun('Activate coverage', 'dart pub global activate coverage'),
    ...ciRun('Test with coverage', 'dart pub global run coverage:test_with_coverage'),
  ],
};

const dartCoverage: CoverageCommand = {
  id: 'dart-test-with-coverage',
  applies: async (facts, fs) =>
    facts.packageManagers.includes('pub') && filesMention(fs, ['pubspec.yaml'], 'test:'),
  commands: (directory) => [
    { command: 'dart', args: ['pub', 'get'] },
    {
      command: 'dart',
      args: ['pub', 'global', 'run', 'coverage:test_with_coverage', '--out', directory],
    },
  ],
};

export const dart: Ecosystem = {
  id: 'dart',
  markers: [
    { file: 'pubspec.yaml', fact: 'languages', value: 'dart' },
    { file: 'pubspec.yaml', fact: 'packageManagers', value: 'pub' },
    { glob: '**/*_test.dart', fact: 'testRunners', value: 'dart-test' },
  ],
  runtimes: [dartRuntime],
  lockfiles: [{ path: 'pubspec.lock', packageManager: 'pub', parse: parsePubspecLock }],
  linters: [{ language: 'dart', configs: ['analysis_options.yaml'] }],
  updateEcosystems: { pub: 'pub' },
  ciRecipes: [dartRecipe],
  testFiles: [/_test\.dart$/],
  dependencyUpdates: [pubUpdates],
  commands: [pubCommands],
  coverage: [dartCoverage],
  sourceExtensions: ['dart'],
  typeEscapes: [
    {
      language: 'dart',
      extensions: ['dart'],
      code: /\bdynamic\b/,
      directive: /\/\/\s*ignore:/,
      comment: '//',
    },
  ],
};

export default definePlugin({ name: 'tolva-plugin-dart', ecosystems: [dart] });
