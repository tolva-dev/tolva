import { outputIfRan, type Rule, type RuleInput } from '@tolva/core';
import { codeMetrics, isGenerated, isTestFile, type MeasuredFile } from '@tolva/plugin';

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
    const files = outputIfRan(input, codeMetrics);
    return files && of(files.filter((file) => isProduct(file.path, input)));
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

function isProduct(path: string, { ecosystems }: RuleInput): boolean {
  return !isTestFile(path) && !isGenerated(path, ecosystems);
}
