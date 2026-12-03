import {
  rawValueRule,
  type MeasuredFile,
  type MeasuredFunction,
  type MetricKind,
} from '@tolva/plugin';

export const cyclomaticTotal = functionValue({
  id: 'complexity/cyclomatic-total',
  summary: 'Cyclomatic complexity summed over the functions of non-test sources (raw value)',
  unit: 'cyclomatic',
  kind: 'size',
  of: (functions) => sum(functions.map((fn) => fn.cyclomatic)),
  part: (fn) => fn.cyclomatic,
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
  kind: 'size',
  of: (functions) => sum(functions.map((fn) => fn.cognitive)),
  part: (fn) => fn.cognitive,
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
  kind?: MetricKind;
  of(functions: MeasuredFunction[]): number;
  /** Each function's share of a total, so a trade-off can show which functions changed. */
  part?(fn: MeasuredFunction): number;
}

/** A raw value over every function the engine measured outside tests and generated files. */
function functionValue({ of, part, ...spec }: FunctionValueSpec) {
  return rawValueRule({
    ...spec,
    of: (files) => of(files.flatMap((file) => file.functions)),
    ...(part && { parts: (files: MeasuredFile[]) => functionParts(files, part) }),
  });
}

/** Each function's value keyed `path#name`; functions sharing a name in a file add up. */
function functionParts(files: MeasuredFile[], part: (fn: MeasuredFunction) => number) {
  return files
    .flatMap((file) => file.functions.map((fn) => [`${file.path}#${fn.name}`, part(fn)] as const))
    .reduce<Record<string, number>>((parts, [key, value]) => {
      parts[key] = (parts[key] ?? 0) + value;
      return parts;
    }, {});
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
