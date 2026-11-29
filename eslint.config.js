import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['**/node_modules/', '**/dist/', '/coverage/', '/reports/', '.claude/'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  { languageOptions: { globals: globals.node } },
  {
    // Concrete plugins are loaded through the registry; only the cli's built-ins import them
    // (docs/design/interfaces/providers.md).
    ignores: ['packages/plugins/**', 'packages/cli/src/runtime/builtins/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@tolva/plugin-*', '**/packages/plugins/**', '**/../plugins/**'],
              message: 'Only packages/plugins may import a plugin; load it through the registry.',
            },
          ],
        },
      ],
    },
  },
);
