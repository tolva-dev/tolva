import { outputOf, type Module, type Provider, type Rule } from '@tolva/core';
import { signalOf } from '../shared/signal.ts';
import { parseJunit, type TestCase } from './junit.ts';

export const testsArtifact = 'tolva-tests';
const defaultSlowSeconds = 5;

export const junit: Provider<TestCase[]> = {
  id: 'junit-tests',
  async run({ artifacts }) {
    const files = (await artifacts.get(testsArtifact)) ?? new Map<string, string>();
    return [...files.entries()]
      .filter(([name]) => name.endsWith('.xml'))
      .flatMap(([, xml]) => parseJunit(xml));
  },
};

export const slowTests: Rule = {
  id: 'tests/slow',
  summary:
    'Tests slower than modules.tests.slowSeconds (default 5) in the tolva-tests JUnit report',
  aspect: 'performance-efficiency',
  severity: 'low',
  uses: [junit.id],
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
  summary: 'Tests from the tolva-tests JUnit artifact: slow tests',
  appliesTo: () => true,
  requires: { artifacts: [testsArtifact] },
  providers: [junit],
  rules: [slowTests],
};

function slowSecondsOf(config: unknown): number {
  const value = (config as { slowSeconds?: unknown } | undefined)?.slowSeconds;
  return typeof value === 'number' && value > 0 ? value : defaultSlowSeconds;
}
