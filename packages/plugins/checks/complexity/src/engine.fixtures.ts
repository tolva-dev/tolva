import type { MeasuredFunction } from '@tolva/plugin';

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
    ...fn,
  };
  const file = { path, language: 'typescript', lines: 40, code: 30, comment: 2, blank: 8 };
  return JSON.stringify({ schema: 1, files: [{ ...file, functions: [measured] }] });
}
