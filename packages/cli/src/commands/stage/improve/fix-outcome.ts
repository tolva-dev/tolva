import type { EditCheck } from '@tolva/agents';
import type { CheckReport, Signal } from '@tolva/core';
import { runTests } from '../revise/agent-repair.ts';
import { describeSignal } from './fix-task.ts';
import type { Candidate } from './select.ts';

export interface Fixed {
  resolved: string[];
  files: string[];
  /** How a rule reading a CI artifact was measured after the fix, for the pull request body. */
  measurement?: Measurement;
}

export type Measurement =
  | { status: 'measured'; command: string; value?: number }
  | { status: 'unmeasured'; artifact: string; reason: string }
  | { status: 'benchmarked'; command: string };

export type Checked = EditCheck<Omit<Fixed, 'files'>>;

const testOutputTail = 8_000;

/** The candidate's signals the fix resolved: gone, or still there with a value the rule calls improved. */
export function settle(candidate: Candidate, found: readonly Signal[]) {
  const after = new Map(found.map((signal) => [signal.fingerprint, signal]));
  const improved = candidate.policy?.improved;
  const left = candidate.signals.flatMap((signal) => {
    const now = after.get(signal.fingerprint);
    return now && !improved?.(signal, now) ? [now] : [];
  });
  const resolved = candidate.signals
    .map((signal) => signal.fingerprint)
    .filter((fingerprint) => !left.some((signal) => signal.fingerprint === fingerprint));
  return { resolved, left: left.length > 0 ? left.map(describeSignal).join('\n') : undefined };
}

/** The configured test command's run, or a pass with `ran: false` when none is configured. */
export async function testsOf(path: string, test: string | undefined) {
  if (!test) return { ok: true, ran: false, output: '' };
  return { ...(await runTests(path, test)), ran: true };
}

export function failingTests(output: string): Extract<Checked, { ok: false }> {
  const left = `Test output:\n${output.slice(-testOutputTail)}`;
  return { ok: false, detail: 'the tests fail after the agent’s change', left };
}

export function signalsOf(report: CheckReport): Signal[] {
  return report.aspects.flatMap((aspect) =>
    aspect.indicators.flatMap((indicator) => indicator.signals),
  );
}

export function indicatorValue(report: CheckReport, rule: string): number | undefined {
  return report.aspects
    .flatMap((aspect) => aspect.indicators)
    .find((indicator) => indicator.id === rule)?.value;
}
