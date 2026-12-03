import { codeMetrics, type Rule, type RuleInput } from '@tolva/plugin';
import { measuredTests, type PlacedTest } from './test-cases.ts';

export const noAssertion = testCount({
  id: 'tests/no-assertion',
  summary:
    'Test cases that run without one assertion of their own; an assertion in a helper they call is not seen (raw value)',
  of: (test) => !test.skipped && test.assertions === 0,
});

export const skipped = testCount({
  id: 'tests/skipped',
  summary:
    'Skipped and pending test cases: `it.skip`, `xit`, `@Disabled`, `#[ignore]`, `t.Skip` (raw value)',
  of: (test) => test.skipped,
});

export const sleeps = testCount({
  id: 'tests/sleep',
  summary:
    'Test cases that sleep or wait on a timer (`sleep`, `setTimeout`, `Thread.sleep`) (raw value)',
  of: (test) => test.sleeps > 0,
});

export const conditional = testCount({
  id: 'tests/conditional',
  summary:
    'Test cases with conditional logic (`if`, `switch`, `match`); Go tests are left out (raw value)',
  of: (test) => test.conditionals > 0,
});

interface TestCountSpec {
  id: string;
  summary: string;
  of(test: PlacedTest): boolean;
}

/** An informational count of the test cases that match, broken down by `path#name`. */
function testCount({ id, summary, of }: TestCountSpec): Rule {
  const matching = (input: RuleInput) => measuredTests(input)?.filter(of);
  return {
    id,
    summary,
    aspect: 'maintainability',
    severity: 'low',
    uses: [codeMetrics.id],
    detect: () => [],
    metric: {
      direction: 'down',
      unit: 'tests',
      informational: true,
      value: (input) => matching(input)?.length,
      parts: (input) =>
        matching(input)?.reduce<Record<string, number>>((parts, test) => {
          const key = `${test.path}#${test.name}`;
          parts[key] = (parts[key] ?? 0) + 1;
          return parts;
        }, {}),
    },
  };
}
