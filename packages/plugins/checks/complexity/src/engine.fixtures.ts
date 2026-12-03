import type { Halstead, MeasuredFunction } from '@tolva/plugin';

const halstead: Halstead = {
  distinctOperators: 4,
  distinctOperands: 4,
  operators: 8,
  operands: 8,
  vocabulary: 8,
  length: 16,
  volume: 48,
  difficulty: 4,
  effort: 192,
};

/** A tolva-metrics report of one file holding one function, with defaults for what is not given. */
export function engineReport(path: string, fn: Partial<MeasuredFunction>): string {
  const measured = {
    name: 'f',
    start: 1,
    end: 10,
    length: 10,
    nloc: 10,
    params: 0,
    cyclomatic: 1,
    cognitive: 0,
    nesting: 0,
    halstead,
    maintainability: 80,
    exported: false,
    documented: false,
    ...fn,
  };
  const file = {
    path,
    language: 'typescript',
    lines: 40,
    code: 30,
    comment: 2,
    blank: 8,
    commentDensity: 6.25,
  };
  return JSON.stringify({ schema: 2, files: [{ ...file, functions: [measured] }] });
}
