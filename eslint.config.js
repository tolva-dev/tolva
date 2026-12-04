import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { forgeWriteMethods } from './packages/forge/src/forge.ts';

// Temporary directories go under the managed temp root, which is removed on exit and swept when
// a run crashed; only its helper (and the agents package's fallback) touch the system's.
const tempHelpers = [
  'packages/cli/src/runtime/storage/temp.ts',
  'packages/agents/src/temp-file.ts',
];
const tempMessage = 'Make temporary directories with tempDir() from runtime/storage/temp.ts.';
const tempSelectors = [
  "ImportDeclaration[source.value=/^(node:)?os$/] ImportSpecifier[imported.name='tmpdir']",
  'ImportDeclaration[source.value=/^(node:)?fs(\\u002Fpromises)?$/] ImportSpecifier[imported.name=/^mkdtemp(Sync)?$/]',
  'MemberExpression[property.name=/^(tmpdir|mkdtemp|mkdtempSync)$/]',
].map((selector) => ({ selector, message: tempMessage }));
const testFiles = ['**/*.test.ts', '**/*.fixtures.ts'];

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
    // the cli's built-in list is the one place that names them.
    ignores: ['packages/plugins/**', 'packages/cli/src/runtime/builtins/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@tolva/plugin-*', '**/packages/plugins/**', '**/../plugins/**'],
              message:
                'Only packages/plugins and the cli built-ins may import a plugin; load it through the registry.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/**/*.ts'],
    ignores: [...tempHelpers, ...testFiles],
    rules: { 'no-restricted-syntax': ['error', ...tempSelectors] },
  },
  {
    // Only the writer holds the forge's write methods and pushes (docs/design/structure/writes.md).
    files: ['packages/cli/src/**/*.ts'],
    ignores: ['packages/cli/src/runtime/writer/**', ...tempHelpers, ...testFiles],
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
