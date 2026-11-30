import type { Ecosystem } from '../contracts/plugin.ts';

/** Test paths in any language: under a test directory, or named `.test.`, `_spec.`, and the like. */
const neutral = /(^|\/)(tests?|spec|__tests__)\/|[._-](test|spec)\.[a-z]+$/;

export type IsTestFile = (path: string) => boolean;

/** Whether a path is a test file: the language-neutral pattern, then the ecosystems' own. */
export function testFiles(ecosystems: readonly Pick<Ecosystem, 'testFiles'>[]): IsTestFile {
  const patterns = [neutral, ...ecosystems.flatMap((ecosystem) => ecosystem.testFiles ?? [])];
  return (path) => patterns.some((pattern) => pattern.test(path));
}
