import type { Aspect, Rule, RuleInput } from '@tolva/core';
import { codeMetrics, measuredProductFiles, type MeasuredFile } from '@tolva/plugin';

export const commentDensity = valueRule({
  id: 'docs/comment-density',
  summary:
    'Comment lines over comment and code lines of non-test, non-generated sources, in percent (raw value)',
  aspect: 'maintainability',
  of: (files) =>
    percent(
      sum(files.map((file) => file.comment)),
      sum(files.map((file) => file.comment + file.code)),
    ),
});

export const docCoverage = valueRule({
  id: 'docs/doc-coverage',
  summary:
    'Exported functions of non-test, non-generated sources with a doc comment or docstring, in percent (raw value)',
  aspect: 'usability',
  of: (files) => {
    const exported = files.flatMap((file) => file.functions).filter((fn) => fn.exported);
    return percent(exported.filter((fn) => fn.documented).length, exported.length);
  },
});

interface ValueSpec {
  id: string;
  summary: string;
  aspect: Aspect;
  of(files: MeasuredFile[]): number | undefined;
}

/** An informational percentage over the engine's files, higher is better; it has no signals. */
function valueRule({ id, summary, aspect, of }: ValueSpec): Rule {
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
    metric: { direction: 'up', unit: '%', value, informational: true },
  };
}

/** `part` over `whole` in percent with two decimals; no value without a whole. */
function percent(part: number, whole: number): number | undefined {
  return whole === 0 ? undefined : Math.round((part * 10_000) / whole) / 100;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
