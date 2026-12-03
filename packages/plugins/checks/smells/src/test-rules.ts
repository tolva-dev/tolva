import { codeMetrics, signalOf, type Rule } from '@tolva/plugin';
import { defaultOf, limitOf } from './options.ts';
import { length, measuredTests, type PlacedTest } from './test-cases.ts';

export const focusedTest: Rule = {
  id: 'tests/focused',
  summary:
    'Focused test cases (`it.only`, `fit`, `fdescribe`), which silently skip every other test of their run',
  aspect: 'reliability',
  severity: 'medium',
  uses: [codeMetrics.id],
  brief:
    'Remove the focus from this test case (`.only`, `fit`, `fdescribe`) so the whole suite runs again. Change nothing else.',
  detect: (input) =>
    (measuredTests(input) ?? [])
      .filter((test) => test.focused)
      .map((test) =>
        testSignal(focusedTest, test, 'focused, so the rest of its suite is skipped', {}),
      ),
};

export const longTest: Rule = {
  id: 'tests/long-test',
  summary: 'Test cases longer than the line budget (modules.smells.maxTestLength, default 100)',
  aspect: 'maintainability',
  severity: 'low',
  uses: [codeMetrics.id],
  thresholds: [{ key: 'maxTestLength', default: defaultOf('maxTestLength') }],
  brief:
    'Shorten this test case: extract its setup into helpers or fixtures and split it into cases that each check one behavior. Keep what it verifies unchanged.',
  detect: (input) => {
    const max = limitOf(input.config, 'maxTestLength');
    return (measuredTests(input) ?? [])
      .filter((test) => length(test) > max)
      .map((test) =>
        testSignal(longTest, test, `${length(test)} lines, over the budget of ${max}`, {
          lines: length(test),
          max,
        }),
      );
  },
};

/** A signal on one test case, fingerprinted by its path and name. */
function testSignal(rule: Rule, test: PlacedTest, message: string, value: object) {
  return signalOf(rule, 'smells', {
    target: { kind: 'test', id: `${test.path}#${test.name}` },
    location: { path: test.path, startLine: test.start, endLine: test.end },
    message: `${test.name}: ${message}`,
    value: { test: test.name, ...value },
    key: [test.path, test.name],
    fixable: 'agent',
  });
}
