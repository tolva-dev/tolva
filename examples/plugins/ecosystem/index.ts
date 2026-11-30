// An ecosystem: everything tolva knows about one language, here Gleam. Every part is optional;
// tolva reads each part from every registered ecosystem. Gleam has no linter configuration (the
// compiler warns), no Dependabot ecosystem, and no coverage tool, so `linters`,
// `updateEcosystems`, and `coverage` stay out, as do `typeEscapes` (Gleam has no escape from its
// type checker but FFI); the built-in ecosystems show those parts.
import {
  ciRun,
  ciStep,
  definePlugin,
  minorLine,
  type CiRecipe,
  type Ecosystem,
  type Locked,
  type PackageManagerCommands,
  type RuntimeSpec,
} from '@tolva/plugin';
import { hexUpdates } from './updates.ts';

const gleamRuntime: RuntimeSpec = {
  id: 'gleam',
  files: [{ path: 'gleam.toml', read: (text) => /^gleam\s*=\s*"[>=~ ]*([\d.]+)/m.exec(text)?.[1] }],
  setupKey: 'gleam-version:',
  images: ['ghcr.io/gleam-lang/gleam'],
  tools: ['gleam'],
  lineOf: minorLine,
  // Release lines by end-of-life date, from the language's support policy; missing lines are not judged.
  endOfLife: {},
};

const lockedPackage = /\{ name = "([\w]+)", version = "([^"]+)"/g;

function parseManifest(text: string): Locked[] {
  return [...text.matchAll(lockedPackage)].map(([, name = '', version = '']) => ({
    name,
    version,
  }));
}

const gleamCommands: PackageManagerCommands = {
  packageManager: 'gleam',
  tool: 'gleam',
  syncLockfile: () => [{ command: 'gleam', args: ['deps', 'download'] }],
  update: ({ name }) => [{ command: 'gleam', args: ['update', name] }],
};

const gleamRecipe: CiRecipe = {
  id: 'gleam',
  applies: async (facts) => facts.packageManagers.includes('gleam'),
  actions: ['erlef/setup-beam'],
  reports: async () => ({}),
  steps: async (_fs, _facts, pin) => [
    ...ciStep([
      `uses: ${pin('erlef/setup-beam')}`,
      'with:',
      "  otp-version: '27'",
      "  gleam-version: '1'",
    ]),
    ...ciRun('Test', 'gleam test'),
  ],
};

export const gleam: Ecosystem = {
  id: 'gleam',
  markers: [
    { file: 'gleam.toml', fact: 'languages', value: 'gleam' },
    { file: 'gleam.toml', fact: 'packageManagers', value: 'gleam' },
  ],
  runtimes: [gleamRuntime],
  lockfiles: [{ path: 'manifest.toml', packageManager: 'gleam', parse: parseManifest }],
  ciRecipes: [gleamRecipe],
  testFiles: [/_test\.gleam$/],
  dependencyUpdates: [hexUpdates],
  commands: [gleamCommands],
  sourceExtensions: ['gleam'],
};

export default definePlugin({ name: 'tolva-plugin-gleam', ecosystems: [gleam] });
