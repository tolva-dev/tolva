import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { forgeWriteMethods } from './packages/forge/src/forge.ts';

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
    // Only the writer holds the forge's write methods and pushes (docs/design/structure/writes.md).
    files: ['packages/cli/src/**/*.ts'],
    ignores: ['packages/cli/src/runtime/writer/**', '**/*.test.ts', '**/*.fixtures.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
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
