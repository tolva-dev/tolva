import { codeMetrics, type MeasuredFile } from './code-metrics.ts';
import type { Aspect, MetricKind, Rule, RuleInput } from './contract.ts';
import { outputIfRan } from './helpers.ts';
import { isGenerated, isTestFile } from './source-files.ts';

/** A raw value over the engine's files: maintainability and lower-is-better unless given. */
export interface RawValueSpec {
  id: string;
  summary: string;
  unit: string;
  aspect?: Aspect;
  direction?: 'up' | 'down';
  /** `size` for a value that grows with the code base, such as a total. */
  kind?: MetricKind;
  /** The value; undefined when the files have nothing to measure. */
  of(files: MeasuredFile[]): number | undefined;
  /** The value's breakdown by part, such as per function, keyed stably across revisions. */
  parts?(files: MeasuredFile[]): Record<string, number>;
}

/** An informational value metric over the engine's non-test, non-generated files; no signals. */
export function rawValueRule(spec: RawValueSpec): Rule {
  const { id, summary, unit, aspect = 'maintainability', direction = 'down', of, parts } = spec;
  const value = overFiles(of);
  const breakdown = parts && { parts: overFiles(parts) };
  const within = (input: RuleInput, inside: (path: string) => boolean) =>
    overFiles((files) => of(files.filter((file) => inside(file.path))))(input);
  const kind = spec.kind && { kind: spec.kind };
  return {
    id,
    summary,
    aspect,
    severity: 'low',
    uses: [codeMetrics.id],
    detect: () => [],
    metric: { direction, unit, value, within, informational: true, ...kind, ...breakdown },
  };
}

function overFiles<T>(read: (files: MeasuredFile[]) => T) {
  return (input: RuleInput): T | undefined => {
    const files = measuredProductFiles(input);
    return files && read(files);
  };
}

/** The engine's non-test, non-generated files; undefined where it did not run. */
export function measuredProductFiles(input: RuleInput): MeasuredFile[] | undefined {
  const files = outputIfRan(input, codeMetrics);
  return files && productFilesOf(files, input.ecosystems);
}

// Every raw value rule reads the same filtered list, so it is filtered once per output.
const productFiles = new WeakMap<
  MeasuredFile[],
  WeakMap<RuleInput['ecosystems'], MeasuredFile[]>
>();

function productFilesOf(files: MeasuredFile[], ecosystems: RuleInput['ecosystems']) {
  const byEcosystems = productFiles.get(files) ?? new WeakMap();
  productFiles.set(files, byEcosystems);
  const known = byEcosystems.get(ecosystems);
  if (known) return known;
  const kept = files.filter(
    (file) => !isTestFile(file.path) && !isGenerated(file.path, ecosystems),
  );
  byEcosystems.set(ecosystems, kept);
  return kept;
}
