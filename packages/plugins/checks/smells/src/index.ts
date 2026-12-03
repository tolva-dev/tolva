import type { Module, Plugin } from '@tolva/plugin';
import { codeMetrics } from '@tolva/plugin';
import {
  catchAll,
  deepCallbacks,
  dynamicEval,
  dynamicImport,
  emptyCatch,
  flagParams,
  largeSwitches,
  longConditions,
  magicNumbers,
  unusedPrivate,
} from './code-values.ts';
import { evalCall, flagArguments, swallowedException } from './function-rules.ts';
import { godFile, godFiles } from './god-files.ts';
import { focusedTest, longTest } from './test-rules.ts';
import { conditional, noAssertion, skipped, sleeps } from './test-values.ts';

export * from './code-values.ts';
export { evalCall, flagArguments, swallowedException } from './function-rules.ts';
export { godFile, godFiles } from './god-files.ts';
export { focusedTest, longTest } from './test-rules.ts';
export { conditional, noAssertion, skipped, sleeps } from './test-values.ts';

export const smells: Module = {
  id: 'smells',
  summary:
    'Code smells, security-sensitive patterns, and test smells found by tolva-metrics: informational counts and conservative budget rules',
  appliesTo: (facts) => facts.languages.some((language) => language !== 'shell'),
  providers: [codeMetrics],
  rules: [
    swallowedException,
    flagArguments,
    godFile,
    evalCall,
    focusedTest,
    longTest,
    emptyCatch,
    catchAll,
    magicNumbers,
    longConditions,
    largeSwitches,
    deepCallbacks,
    flagParams,
    unusedPrivate,
    godFiles,
    dynamicEval,
    dynamicImport,
    noAssertion,
    skipped,
    sleeps,
    conditional,
  ],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-smells', modules: [smells] };

export default plugin;
