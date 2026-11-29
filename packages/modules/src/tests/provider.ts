import type { Provider } from '@tolva/core';
import { parseJunit, type TestCase } from './junit.ts';

export const testsArtifact = 'tolva-tests';

export const junit: Provider<TestCase[]> = {
  id: 'junit-tests',
  run: async ({ artifacts }) =>
    testsIn((await artifacts.get(testsArtifact)) ?? new Map<string, string>()),
};

export function testsIn(files: ReadonlyMap<string, string>): TestCase[] {
  return [...files.entries()]
    .filter(([name]) => name.endsWith('.xml'))
    .flatMap(([, xml]) => parseJunit(xml));
}
