import type { RunEvent } from '../events/run-event.ts';

/** A review `agent/report` at `at` with this usage and billing. */
export function billedReport(
  at: string,
  usage: object,
  billing?: object,
  agent = 'claude',
): RunEvent {
  const payload = { stage: 'review', agent, outcome: 'ran', usage, ...(billing && { billing }) };
  const envelope = { id: at, run: at, at, v: 1, repo: 'o/a', subject: { kind: 'pull', number: 1 } };
  return { ...envelope, version: 'h', kind: 'agent/report', payload } as RunEvent;
}

/** A subscription billing on `plan` with one window. */
export function subscription(name: string, usedPercent: number, resetsAt?: string, plan = 'max') {
  return {
    mode: 'subscription',
    plan,
    windows: [{ name, usedPercent, ...(resetsAt && { resetsAt }) }],
  };
}
