import {
  outputOf,
  reportArtifacts,
  signalOf,
  type Module,
  type Plugin,
  type Rule,
} from '@tolva/core';
import { flakyTests, recordsProvider } from './flaky.ts';
import { junit } from './provider.ts';

export { junit } from './provider.ts';

const defaultSlowSeconds = 5;

export const slowTests: Rule = {
  id: 'tests/slow',
  summary:
    'Tests slower than modules.tests.slowSeconds (default 5) in the tolva-tests JUnit report',
  aspect: 'performance-efficiency',
  severity: 'low',
  uses: [junit.id],
  thresholds: [{ key: 'slowSeconds', default: defaultSlowSeconds }],
  brief:
    'Make these tests faster without weakening what they check: replace real waits with fake timers or events, share expensive setup, and narrow fixtures. Keep every assertion.',
  detect: (input) => {
    const limit = slowSecondsOf(input.config);
    return outputOf(input, junit)
      .filter((test) => test.seconds > limit)
      .map((test) => {
        const path = test.file ?? (test.classname.includes('/') ? test.classname : undefined);
        return signalOf(slowTests, 'tests', {
          target: { kind: 'test', id: `${test.classname} > ${test.name}` },
          location: path ? { path, startLine: 1 } : null,
          message: `${test.name} takes ${test.seconds.toFixed(1)}s`,
          value: { seconds: test.seconds },
          key: [test.classname, test.name],
          fixable: 'agent',
        });
      });
  },
};

export const tests: Module = {
  id: 'tests',
  summary: 'Tests from the tolva-tests JUnit artifact: slow and flaky tests',
  appliesTo: () => true,
  requires: { artifacts: [reportArtifacts.tests] },
  providers: [junit, recordsProvider],
  rules: [slowTests, flakyTests],
};

function slowSecondsOf(config: unknown): number {
  const value = (config as { slowSeconds?: unknown } | undefined)?.slowSeconds;
  return typeof value === 'number' && value > 0 ? value : defaultSlowSeconds;
}

export const plugin: Plugin = { name: '@tolva/plugin-checks-tests', modules: [tests] };

export default plugin;
