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
  /** Comment lines over comment and code lines, in percent. */
  commentDensity: number;
  functions: MeasuredFunction[];
  /** Assertions of test frameworks (`expect`, `assert`, `assert_eq!`); left out when none. */
  assertions?: number;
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
  /** The deepest nesting of conditionals, loops, and switches; 0 without any. */
  nesting: number;
  halstead: Halstead;
  /** The maintainability index, 0 to 100, higher is easier to maintain. */
  maintainability: number;
  /** Part of the file's public interface, as its language marks it. */
  exported: boolean;
  /** Preceded by a doc comment, or opened by a docstring. */
  documented: boolean;
}

/** Halstead's measures from the operator and operand tokens of one function. */
export interface Halstead {
  distinctOperators: number;
  distinctOperands: number;
  operators: number;
  operands: number;
  vocabulary: number;
  length: number;
  volume: number;
  difficulty: number;
  effort: number;
}

const schema = 2;

/** The version of `crates/tolva-metrics` every run of the engine pins. */
export const tolvaMetricsVersion = '0.6.0';

/**
 * tolva-metrics, tolva's tree-sitter engine (`crates/tolva-metrics`), at the crate's version. It is
 * an installed binary on the PATH only: it reads the files of the checkout and runs nothing from it.
 */
export const tolvaMetricsTool: ToolRequirement = {
  name: 'tolva-metrics',
  version: tolvaMetricsVersion,
  launcher: 'binary',
  builtFrom: 'crates/tolva-metrics',
  run: ['--root', '{root}'],
};

/** Size, complexity, and documentation of every source file in the languages the engine supports. */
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
