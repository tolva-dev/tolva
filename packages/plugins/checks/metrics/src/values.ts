import type { Rule, RuleInput } from '@tolva/core';
import { codeMetrics, measuredProductFiles, type MeasuredFile } from '@tolva/plugin';

export const codeLines = valueRule({
  id: 'metrics/code-lines',
  summary:
    'Lines of code in non-test, non-generated sources, without comments and blanks (raw value)',
  unit: 'lines',
  of: (files) => files.reduce((total, file) => total + file.code, 0),
});

export const fileCount = valueRule({
  id: 'metrics/files',
  summary: 'Non-test, non-generated source files the metrics engine measures (raw value)',
  unit: 'files',
  of: (files) => files.length,
});

interface ValueSpec {
  id: string;
  summary: string;
  unit: string;
  of(files: MeasuredFile[]): number;
}

/** An informational value metric over the engine's files; it has no signals. */
function valueRule({ id, summary, unit, of }: ValueSpec): Rule {
  const value = (input: RuleInput) => {
    const files = measuredProductFiles(input);
    return files && of(files);
  };
  return {
    id,
    summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [codeMetrics.id],
    detect: () => [],
    metric: { direction: 'down', unit, value, informational: true },
  };
}
