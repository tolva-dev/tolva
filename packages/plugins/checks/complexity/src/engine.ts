import type { MeasuredFile } from '@tolva/plugin';
import type { FunctionMetrics } from './lizard.ts';

/** The engine's functions in lizard's terms, so the rules read either provider alike. */
export function engineFunctions(files: readonly MeasuredFile[]): FunctionMetrics[] {
  return files.flatMap((file) =>
    file.functions.map((fn) => ({
      path: file.path,
      name: fn.name,
      startLine: fn.start,
      endLine: fn.end,
      nloc: fn.nloc,
      ccn: fn.cyclomatic,
      parameters: fn.params,
    })),
  );
}
