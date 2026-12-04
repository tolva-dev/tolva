import type { ModuleRules, TypeEscapeSpec } from '@tolva/plugin';
import { tsconfig } from './tsconfig.ts';

/** `any` forms in code, and the comments that switch the checker off. */
export const typescriptEscapes: TypeEscapeSpec = {
  language: 'typescript',
  extensions: ['ts', 'tsx', 'mts', 'cts'],
  code: new RegExp([String.raw`(?::|\bas)\s*any\b`, '<any>', String.raw`\bany\[\]`].join('|')),
  directive: new RegExp(['@ts-ignore', '@ts-nocheck'].join('|')),
  comment: '//',
};

/** The tsconfig provider feeds the `types` module's `types/strict-off`. */
export const typesRules: ModuleRules = {
  module: 'types',
  providers: [tsconfig],
  rules: [],
  feeds: ['types/strict-off'],
};
