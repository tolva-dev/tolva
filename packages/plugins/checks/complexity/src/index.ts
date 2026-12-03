import type { Module, Plugin, Rule } from '@tolva/core';
import { codeMetrics } from '@tolva/plugin';
import { defaultOf, functionSignal, limitOf } from './budget.ts';
import { deepNesting } from './deep-nesting.ts';
import { measuredFunctions } from './functions.ts';
import { lizard } from './lizard.ts';
import { cognitiveTotal, cyclomaticMax, cyclomaticTotal, nestingMax, paramsMax } from './values.ts';

export { deepNesting } from './deep-nesting.ts';
export { engineFunctions } from './engine.ts';
export { lizard, lizardTool, parseLizardCsv, type FunctionMetrics } from './lizard.ts';
export { cognitiveTotal, cyclomaticMax, cyclomaticTotal, nestingMax, paramsMax } from './values.ts';

export const complexFunction: Rule = {
  id: 'complexity/complex-function',
  summary:
    'Functions above the cyclomatic complexity budget (modules.complexity.maxCcn, default 15)',
  aspect: 'maintainability',
  severity: 'low',
  uses: [codeMetrics.id, lizard.id],
  thresholds: [{ key: 'maxCcn', default: defaultOf('maxCcn') }],
  brief:
    'Reduce the cyclomatic complexity of this function: extract well-named helpers, replace nested conditionals with early returns or lookup tables, and keep its behavior and signature unchanged.',
  detect: (input) => {
    const max = limitOf(input.config, 'maxCcn');
    return measuredFunctions(input)
      .filter((fn) => fn.ccn > max)
      .map((fn) =>
        functionSignal(complexFunction, fn, `complexity ${fn.ccn}, over the budget of ${max}`, {
          ccn: fn.ccn,
          max,
        }),
      );
  },
};

export const longFunction: Rule = {
  id: 'complexity/long-function',
  summary: 'Functions longer than the line budget (modules.complexity.maxLength, default 80)',
  aspect: 'maintainability',
  severity: 'low',
  uses: [codeMetrics.id, lizard.id],
  thresholds: [{ key: 'maxLength', default: defaultOf('maxLength') }],
  brief:
    'Split this function into smaller functions along the steps it performs. Keep its behavior and signature unchanged.',
  detect: (input) => {
    const max = limitOf(input.config, 'maxLength');
    return measuredFunctions(input)
      .filter((fn) => fn.nloc > max)
      .map((fn) =>
        functionSignal(longFunction, fn, `${fn.nloc} lines of code, over the budget of ${max}`, {
          nloc: fn.nloc,
          max,
        }),
      );
  },
};

export const complexity: Module = {
  id: 'complexity',
  summary:
    'Function complexity, length, and nesting, measured by tolva-metrics, or lizard without it',
  appliesTo: (facts) => facts.languages.some((language) => language !== 'shell'),
  providers: [codeMetrics, lizard],
  rules: [
    complexFunction,
    longFunction,
    deepNesting,
    cyclomaticTotal,
    cyclomaticMax,
    cognitiveTotal,
    nestingMax,
    paramsMax,
  ],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-complexity', modules: [complexity] };

export default plugin;
