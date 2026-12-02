import { codeMetrics, type MeasuredFile } from './code-metrics.ts';
import type { RuleInput } from './contract.ts';
import { outputIfRan } from './helpers.ts';
import { isGenerated, isTestFile } from './source-files.ts';

/** The engine's non-test, non-generated files, which raw values read; undefined where it did not run. */
export function measuredProductFiles(input: RuleInput): MeasuredFile[] | undefined {
  return outputIfRan(input, codeMetrics)?.filter(
    (file) => !isTestFile(file.path) && !isGenerated(file.path, input.ecosystems),
  );
}
