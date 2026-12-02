import { rawValueRule, type MeasuredFunction } from '@tolva/plugin';

export const cyclomaticTotal = functionValue({
  id: 'complexity/cyclomatic-total',
  summary: 'Cyclomatic complexity summed over the functions of non-test sources (raw value)',
  unit: 'cyclomatic',
  of: (functions) => sum(functions.map((fn) => fn.cyclomatic)),
});

export const cyclomaticMax = functionValue({
  id: 'complexity/cyclomatic-max',
  summary: 'The highest cyclomatic complexity of a function in non-test sources (raw value)',
  unit: 'cyclomatic',
  of: (functions) => Math.max(0, ...functions.map((fn) => fn.cyclomatic)),
});

export const cognitiveTotal = functionValue({
  id: 'complexity/cognitive-total',
  summary: 'Cognitive complexity summed over the functions of non-test sources (raw value)',
  unit: 'cognitive',
  of: (functions) => sum(functions.map((fn) => fn.cognitive)),
});

export const nestingMax = functionValue({
  id: 'complexity/nesting-max',
  summary: 'The deepest nesting of a function in non-test sources (raw value)',
  unit: 'depth',
  of: (functions) => Math.max(0, ...functions.map((fn) => fn.nesting)),
});

export const paramsMax = functionValue({
  id: 'complexity/params-max',
  summary: 'The most parameters of a function in non-test sources (raw value)',
  unit: 'parameters',
  of: (functions) => Math.max(0, ...functions.map((fn) => fn.params)),
});

interface FunctionValueSpec {
  id: string;
  summary: string;
  unit: string;
  of(functions: MeasuredFunction[]): number;
}

/** A raw value over every function the engine measured outside tests and generated files. */
function functionValue({ of, ...spec }: FunctionValueSpec) {
  return rawValueRule({ ...spec, of: (files) => of(files.flatMap((file) => file.functions)) });
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
