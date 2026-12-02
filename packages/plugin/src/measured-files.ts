import { codeMetrics, type MeasuredFile } from './code-metrics.ts';
import type { Aspect, Rule, RuleInput } from './contract.ts';
import { outputIfRan } from './helpers.ts';
import { isGenerated, isTestFile } from './source-files.ts';

/** A raw value over the engine's files: maintainability and lower-is-better unless given. */
export interface RawValueSpec {
  id: string;
  summary: string;
  unit: string;
  aspect?: Aspect;
  direction?: 'up' | 'down';
  /** The value; undefined when the files have nothing to measure. */
  of(files: MeasuredFile[]): number | undefined;
}

/** An informational value metric over the engine's non-test, non-generated files; no signals. */
export function rawValueRule(spec: RawValueSpec): Rule {
  const { id, summary, unit, aspect = 'maintainability', direction = 'down', of } = spec;
  const value = (input: RuleInput) => {
    const files = measuredProductFiles(input);
    return files && of(files);
  };
  return {
    id,
    summary,
    aspect,
    severity: 'low',
    uses: [codeMetrics.id],
    detect: () => [],
    metric: { direction, unit, value, informational: true },
  };
}

/** The engine's non-test, non-generated files; undefined where it did not run. */
export function measuredProductFiles(input: RuleInput): MeasuredFile[] | undefined {
  return outputIfRan(input, codeMetrics)?.filter(
    (file) => !isTestFile(file.path) && !isGenerated(file.path, input.ecosystems),
  );
}
