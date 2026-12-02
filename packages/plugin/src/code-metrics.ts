import type { Provider } from './contract.ts';
import type { ToolRequirement } from './tools.ts';

/** One source file as tolva's metrics engine measured it; `path` is relative to the repository root. */
export interface MeasuredFile {
  path: string;
  language: string;
  lines: number;
  /** Rows a non-comment token touches. */
  code: number;
  comment: number;
  blank: number;
  functions: MeasuredFunction[];
}

/** One function; nested functions are measured on their own and left out of their parent. */
export interface MeasuredFunction {
  name: string;
  /** One-based and inclusive. */
  start: number;
  end: number;
  length: number;
  /** Lines of code of the function itself, without comments, blank lines, and nested functions. */
  nloc: number;
  params: number;
  cyclomatic: number;
  cognitive: number;
}

const schema = 1;

/**
 * tolva-metrics, tolva's tree-sitter engine (`crates/tolva-metrics`), at the crate's version. It is
 * an installed binary on the PATH only: it reads the files of the checkout and runs nothing from it.
 */
export const tolvaMetricsTool: ToolRequirement = {
  name: 'tolva-metrics',
  version: '0.2.0',
  launcher: 'binary',
  builtFrom: 'crates/tolva-metrics',
  run: ['--root', '{root}'],
};

/** Size and complexity of every source file in the languages the engine supports. */
export const codeMetrics: Provider<MeasuredFile[]> = {
  id: 'tolva-metrics',
  requires: { tools: [tolvaMetricsTool] },
  run: async ({ tools }) => parseCodeMetrics((await tools.run(tolvaMetricsTool)).stdout),
};

/** The files of the engine's JSON report; a schema it does not know is an error, not an empty run. */
export function parseCodeMetrics(text: string): MeasuredFile[] {
  const report = JSON.parse(text) as { schema?: unknown; files?: MeasuredFile[] };
  if (report.schema !== schema)
    throw new Error(`tolva-metrics output schema ${String(report.schema)} is not ${schema}`);
  return report.files ?? [];
}
