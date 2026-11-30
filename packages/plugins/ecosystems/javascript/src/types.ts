import {
  outputOf,
  signalOf,
  type ModuleRules,
  type Rule,
  type TypeEscapeSpec,
} from '@tolva/plugin';
import { tsconfig } from './tsconfig.ts';

/** `any` forms in code, and the comments that switch the checker off. */
export const typescriptEscapes: TypeEscapeSpec = {
  language: 'typescript',
  extensions: ['ts', 'tsx', 'mts', 'cts'],
  code: new RegExp([String.raw`(?::|\bas)\s*any\b`, '<any>', String.raw`\bany\[\]`].join('|')),
  directive: new RegExp(['@ts-ignore', '@ts-nocheck'].join('|')),
  comment: '//',
};

export const strictOff: Rule = {
  id: 'types/strict-off',
  summary: 'TypeScript projects without strict mode',
  aspect: 'maintainability',
  severity: 'medium',
  uses: [tsconfig.id],
  brief:
    'Enable `"strict": true` in tsconfig.json and fix the type errors it reveals without changing behavior. If that is too large, enable it and add the narrowest per-line suppressions with a TODO.',
  detect: (input) => {
    const config = outputOf(input, tsconfig);
    if (!config || config.strict !== false) return [];
    const location = { path: config.path, startLine: 1 };
    const spec = {
      target: { kind: 'file', id: config.path },
      location,
      message: 'strict mode is off',
      key: [config.path],
      fixable: 'agent' as const,
    };
    return [signalOf(strictOff, 'types', spec)];
  },
};

/** The `types` module's TypeScript compiler settings rule. */
export const typesRules: ModuleRules = {
  module: 'types',
  providers: [tsconfig],
  rules: [strictOff],
};
