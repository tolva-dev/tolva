import { reportIn } from '../../quality/fix/index.ts';
import type { CheckContext } from './fix-checks.ts';
import {
  failingTests,
  indicatorValue,
  settle,
  signalsOf,
  testsOf,
  type Checked,
} from './fix-outcome.ts';
import { remeasure } from './remeasure.ts';
import type { Candidate } from './select.ts';

/**
 * Checks a fix of a rule that reads a CI artifact: the artifact is produced again in the worktree
 * (its command runs the tests) and the rule re-run on it; without a command, a test-only fix stands
 * on the configured tests and is marked as not re-measured.
 */
export async function remeasuredCheck(
  path: string,
  candidate: Candidate,
  artifact: string,
  context: CheckContext,
): Promise<Checked> {
  const measured = await remeasure(path, artifact, context);
  if (measured.status === 'failed') return failingTests(measured.output);
  if (measured.status === 'unavailable')
    return unmeasuredCheck(path, candidate, { artifact, reason: measured.reason }, context);
  const report = await reportIn(path, context.ctx, context.modules, measured.artifacts);
  const { resolved, left } = settle(candidate, signalsOf(report));
  if (resolved.length === 0)
    return {
      ok: false,
      detail: `no signal improved when re-measured with ${measured.command}`,
      left,
    };
  const value = indicatorValue(report, candidate.rule);
  const measurement = { status: 'measured' as const, command: measured.command };
  return {
    ok: true,
    value: { resolved, measurement: { ...measurement, ...(value !== undefined && { value }) } },
    left,
  };
}

async function unmeasuredCheck(
  path: string,
  candidate: Candidate,
  { artifact, reason }: { artifact: string; reason: string },
  context: CheckContext,
): Promise<Checked> {
  if (candidate.policy?.changes !== 'tests')
    return { ok: false, detail: `${candidate.rule} could not be re-measured: ${reason}` };
  const tests = await testsOf(path, context.test);
  if (!tests.ok) return failingTests(tests.output);
  const resolved = candidate.signals.map((signal) => signal.fingerprint);
  const untested = tests.ran
    ? '; the configured tests pass'
    : '; no test command is configured (`revise.test`), so no tests ran';
  return {
    ok: true,
    value: {
      resolved,
      measurement: { status: 'unmeasured', artifact, reason: `${reason}${untested}` },
    },
  };
}
