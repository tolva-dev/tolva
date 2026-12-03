import { testFiles } from '@tolva/core';
import {
  codeMetrics,
  isGenerated,
  outputIfRan,
  type MeasuredFile,
  type Rule,
  type RuleInput,
} from '@tolva/plugin';

export const testRatio = testValueRule({
  id: 'tests/test-ratio',
  summary:
    'Lines of test code per line of non-test code, test files by the ecosystems’ test paths (raw value)',
  unit: 'ratio',
  of: ({ tests, product }) => ratio(codeOf(tests), codeOf(product)),
});

export const assertionDensity = testValueRule({
  id: 'tests/assertion-density',
  summary: 'Assertions per 100 lines of test code, as tolva-metrics counts them (raw value)',
  unit: 'per 100 lines',
  of: ({ tests }) => ratio(100 * sum(tests.map((file) => file.assertions ?? 0)), codeOf(tests)),
});

/** The engine's non-generated files, split into test files and the rest. */
export interface SplitFiles {
  tests: MeasuredFile[];
  product: MeasuredFile[];
}

interface TestValueSpec {
  id: string;
  summary: string;
  unit: string;
  of(files: SplitFiles): number | undefined;
}

/** An informational value over the engine's files, higher is better; none where it did not run. */
function testValueRule({ id, summary, unit, of }: TestValueSpec): Rule {
  const value = (input: RuleInput) => {
    const files = splitFiles(input);
    return files && of(files);
  };
  return {
    id,
    summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [codeMetrics.id],
    detect: () => [],
    metric: { direction: 'up', unit, value, informational: true },
  };
}

/** Test and other files among the engine's non-generated ones; undefined where it did not run. */
export function splitFiles(input: RuleInput): SplitFiles | undefined {
  const files = outputIfRan(input, codeMetrics)?.filter(
    (file) => !isGenerated(file.path, input.ecosystems),
  );
  if (!files) return undefined;
  const isTest = testFiles(input.ecosystems);
  return {
    tests: files.filter((file) => isTest(file.path)),
    product: files.filter((file) => !isTest(file.path)),
  };
}

function codeOf(files: MeasuredFile[]): number {
  return sum(files.map((file) => file.code));
}

/** `part` over `whole`, to two decimals; none for an empty whole. */
function ratio(part: number, whole: number): number | undefined {
  return whole === 0 ? undefined : Math.round((part / whole) * 100) / 100;
}

function sum(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
