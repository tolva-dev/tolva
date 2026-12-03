import type { EditCheck } from '@tolva/agents';
import type { IsTestFile } from '@tolva/core';
import { changedFiles } from '../improve/fix-checks.ts';
import { testsOf } from '../improve/fix-outcome.ts';
import { tampering } from '../revise/agent-repair.ts';

/** What the checks found in a passing implementation: the files changed, and whether tests ran. */
export interface Implemented {
  files: string[];
  tested: boolean;
}

const testOutputTail = 8_000;

/**
 * The checks after an implementation: it changed something, weakened no test, and the repository's
 * tests (`revise.test`) pass. Claim cases are not run here: Verify runs them on the pull request.
 */
export async function checkImplementation(
  path: string,
  { test, isTest }: { test: string | undefined; isTest: IsTestFile },
): Promise<EditCheck<Implemented>> {
  const files = await changedFiles(path);
  if (files.length === 0) return { ok: false, detail: 'the agent changed nothing' };
  const weakened = await tampering(path, isTest);
  if (weakened)
    return { ok: false, refused: true, detail: `the change weakens tests (${weakened})` };
  const tests = await testsOf(path, test);
  if (!tests.ok)
    return {
      ok: false,
      detail: 'the tests fail after the agent’s change',
      left: `Test output:\n${tests.output.slice(-testOutputTail)}`,
    };
  return { ok: true, value: { files, tested: tests.ran } };
}

/** What the checks found in a passing reproduction: the test files it wrote. */
export interface Reproduced {
  tests: string[];
}

/**
 * The checks after a reproduction: it wrote something, only test files, and weakened no test.
 * Its tests are not run here: the recipe's gate runs them on the base, where they must fail.
 */
export async function checkReproduction(
  path: string,
  isTest: IsTestFile,
): Promise<EditCheck<Reproduced>> {
  const files = await changedFiles(path);
  if (files.length === 0) return { ok: false, detail: 'the agent wrote no test' };
  const outside = files.filter((file) => !isTest(file));
  if (outside.length > 0)
    return {
      ok: false,
      refused: true,
      detail: `a reproduction changes tests only (${outside.join(', ')})`,
    };
  const weakened = await tampering(path, isTest);
  if (weakened)
    return { ok: false, refused: true, detail: `the change weakens tests (${weakened})` };
  return { ok: true, value: { tests: files } };
}
