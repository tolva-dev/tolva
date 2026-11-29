import { outputOf, signalOf, type HistoryEntry, type Provider, type Rule } from '@tolva/core';
import { junit } from './provider.ts';
import { testId, type TestCase } from './junit.ts';

export const flakyTests: Rule = {
  id: 'tests/flaky',
  summary:
    'Tests that pass and fail without a cause: retried to pass, or failing, passing, then failing again on the default branch',
  aspect: 'reliability',
  severity: 'medium',
  uses: [junit.id, 'history-records'],
  edits: ['**/*'],
  brief:
    'Make these tests deterministic: remove dependence on timing, ordering, shared state, the network, and the current date, using fakes or fixtures. Keep every assertion; do not add retries.',
  detect: (input) => {
    const tests = outputOf(input, junit);
    const records = outputOf(input, recordsProvider);
    return tests
      .filter((test) => test.retried || alternates(testId(test), test.failed, records))
      .map((test) => {
        const path = test.file ?? (test.classname.includes('/') ? test.classname : undefined);
        return signalOf(flakyTests, 'tests', {
          target: { kind: 'test', id: testId(test) },
          location: path ? { path, startLine: 1 } : null,
          message: test.retried
            ? `${test.name} passed only after a retry`
            : `${test.name} failed, passed, and failed again on the default branch`,
          key: [test.classname, test.name],
          fixable: 'agent',
        });
      });
  },
};

/** The recorded history, exposed to rules through a provider. */
export const recordsProvider: Provider<readonly HistoryEntry[]> = {
  id: 'history-records',
  run: async ({ records }) => records,
};

/** Failed, then passed, then failed again across recorded runs and this one. */
function alternates(id: string, failedNow: boolean, records: readonly HistoryEntry[]): boolean {
  const outcomes = [
    ...records.flatMap((record) => (record.failedTests ? [record.failedTests.includes(id)] : [])),
    failedNow,
  ];
  const firstFail = outcomes.indexOf(true);
  const pass = outcomes.indexOf(false, firstFail + 1);
  return firstFail !== -1 && pass !== -1 && outcomes.indexOf(true, pass + 1) !== -1;
}

export function failedTestIds(tests: TestCase[]): string[] {
  return tests.filter((test) => test.failed).map(testId);
}
