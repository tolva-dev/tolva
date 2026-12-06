import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { forgeWriteMethods } from './packages/forge/src/forge.ts';

// Temporary directories go under the managed temp root, which is removed on exit and swept when
// a run crashed; only its helper (and the agents package's fallback) touch the system's.
const tempHelpers = ['packages/runtime/src/storage/temp.ts', 'packages/agents/src/temp-file.ts'];
const tempMessage = 'Make temporary directories with tempDir() from runtime/storage/temp.ts.';
const tempSelectors = [
  "ImportDeclaration[source.value=/^(node:)?os$/] ImportSpecifier[imported.name='tmpdir']",
  'ImportDeclaration[source.value=/^(node:)?fs(\\u002Fpromises)?$/] ImportSpecifier[imported.name=/^mkdtemp(Sync)?$/]',
  'MemberExpression[property.name=/^(tmpdir|mkdtemp|mkdtempSync)$/]',
].map((selector) => ({ selector, message: tempMessage }));
const testFiles = ['**/*.test.ts', '**/*.fixtures.ts'];

const pluginImports = {
  group: ['@tolva/plugin-*', '**/packages/plugins/**', '**/../plugins/**'],
  message:
    'Only packages/plugins and the runtime built-ins may import a plugin; load it through the registry.',
};
const cliImports = {
  group: ['@tolva/cli', '@tolva/cli/*', '**/cli/src/**'],
  message: '@tolva/cli sits on top: the runtime and the CI package never import it.',
};
const ciImports = {
  group: ['@tolva/ci', '@tolva/ci/*', '**/ci/src/**'],
  message: 'The runtime sits below the CI package and never imports it.',
};
const ciBoundary = {
  group: [
    '@tolva/runtime/daemon/*',
    '@tolva/runtime/notify/*',
    '@tolva/runtime/edits/*',
    '@tolva/runtime/rank/*',
  ],
  message: 'tolva-ci runs no daemon, notify step, or agent edit; that part belongs to @tolva/cli.',
};

/** `no-restricted-imports` with the plugin rule and the given patterns. */
function restrictedImports(...patterns) {
  return { 'no-restricted-imports': ['error', { patterns: [pluginImports, ...patterns] }] };
}

export default defineConfig(
  {
    ignores: [
      '**/node_modules/',
      '**/dist/',
      '/coverage/',
      '/reports/',
      '.claude/',
      'site/.astro/',
      // deliberately smelly samples the engine's smell tests read
      'crates/tolva-metrics/tests/smells/fixtures/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strict,
  { languageOptions: { globals: globals.node } },
  {
    // Concrete plugins are loaded through the registry, never imported (docs/design/interfaces/providers.md);
    // the runtime's built-in list is the one place that names them.
    ignores: ['packages/plugins/**', 'packages/runtime/src/builtins/**'],
    rules: restrictedImports(),
  },
  {
    // The runtime sits below both binaries (docs/design/structure/layout.md).
    files: ['packages/runtime/src/**/*.ts'],
    ignores: ['packages/runtime/src/builtins/**'],
    rules: restrictedImports(cliImports, ciImports),
  },
  {
    // tolva-ci runs in CI jobs: no CLI commands, daemon, notify step, or agent edits (#415).
    files: ['packages/ci/src/**/*.ts'],
    rules: restrictedImports(cliImports, ciBoundary),
  },
  {
    files: ['packages/**/*.ts'],
    ignores: [...tempHelpers, ...testFiles],
    rules: { 'no-restricted-syntax': ['error', ...tempSelectors] },
  },
  {
    // Only the writer holds the forge's write methods and pushes (docs/design/structure/writes.md).
    files: ['packages/{cli,ci,runtime}/src/**/*.ts'],
    ignores: ['packages/runtime/src/writer/**', ...tempHelpers, ...testFiles],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...tempSelectors,
        {
          selector: `CallExpression > MemberExpression.callee[property.name=/^(${forgeWriteMethods.join('|')})$/]`,
          message:
            'Forge writes go through the writer: build a Write and pass it to writeAccess().writer.',
        },
        {
          selector:
            "CallExpression[callee.name='git'] > ArrayExpression > Literal:first-child[value='push']",
          message:
            'Pushes go through the writer as a `push` write, so they use the forge identity.',
        },
      ],
    },
  },
);
