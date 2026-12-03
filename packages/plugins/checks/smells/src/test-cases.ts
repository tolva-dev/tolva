import { testFiles } from '@tolva/core';
import {
  codeMetrics,
  isGenerated,
  outputIfRan,
  type MeasuredTest,
  type RuleInput,
} from '@tolva/plugin';

/** A test case with the path of its file. */
export interface PlacedTest extends MeasuredTest {
  path: string;
}

/** Directories of sample code a test reads, whose test cases are data rather than tests. */
const fixtureDirs = new Set(['fixtures', '__fixtures__', 'testdata']);

/**
 * The engine's test cases in test files, and in Rust files, whose tests sit in the module they
 * test; generated files and fixtures left out. Undefined where the engine did not run.
 */
export function measuredTests(input: RuleInput): PlacedTest[] | undefined {
  const files = outputIfRan(input, codeMetrics);
  if (!files) return undefined;
  const isTest = testFiles(input.ecosystems);
  return files
    .filter((file) => isTest(file.path) || file.language === 'rust')
    .filter((file) => !isGenerated(file.path, input.ecosystems) && !isFixture(file.path))
    .flatMap((file) => (file.tests ?? []).map((test) => ({ ...test, path: file.path })));
}

export function length(test: MeasuredTest): number {
  return test.end - test.start + 1;
}

function isFixture(path: string): boolean {
  return path.split('/').some((part) => fixtureDirs.has(part));
}
