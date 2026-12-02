import type { Rule, RuleInput } from '@tolva/core';
import { codeMetrics, type MeasuredFunction } from '@tolva/plugin';
import { engineMeasured } from './functions.ts';

export const cyclomaticTotal = valueRule({
  id: 'complexity/cyclomatic-total',
  summary: 'Cyclomatic complexity summed over the functions of non-test sources (raw value)',
  unit: 'cyclomatic',
  of: (functions) => sum(functions.map((fn) => fn.cyclomatic)),
});

export const cyclomaticMax = valueRule({
  id: 'complexity/cyclomatic-max',
  summary: 'The highest cyclomatic complexity of a function in non-test sources (raw value)',
  unit: 'cyclomatic',
  of: (functions) => Math.max(0, ...functions.map((fn) => fn.cyclomatic)),
});

export const cognitiveTotal = valueRule({
  id: 'complexity/cognitive-total',
  summary: 'Cognitive complexity summed over the functions of non-test sources (raw value)',
  unit: 'cognitive',
  of: (functions) => sum(functions.map((fn) => fn.cognitive)),
});

export const nestingMax = valueRule({
  id: 'complexity/nesting-max',
  summary: 'The deepest nesting of a function in non-test sources (raw value)',
  unit: 'depth',
  of: (functions) => Math.max(0, ...functions.map((fn) => fn.nesting)),
});

export const paramsMax = valueRule({
  id: 'complexity/params-max',
  summary: 'The most parameters of a function in non-test sources (raw value)',
  unit: 'parameters',
  of: (functions) => Math.max(0, ...functions.map((fn) => fn.params)),
});

interface ValueSpec {
  id: string;
  summary: string;
  unit: string;
  of(functions: MeasuredFunction[]): number;
}

/** An informational value metric over the engine's functions; it has no signals. */
function valueRule({ id, summary, unit, of }: ValueSpec): Rule {
  const value = (input: RuleInput) => {
    const functions = engineMeasured(input);
    return functions && of(functions);
  };
  return {
    id,
    summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [codeMetrics.id],
    detect: () => [],
    metric: { direction: 'down', unit, value, informational: true },
  };
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
