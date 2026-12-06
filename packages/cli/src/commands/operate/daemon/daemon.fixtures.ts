import type { RunEvent, Subject } from '@tolva/core';

let sequence = 0;

/** A `command/run` event of a command on a subject at a time, with its result. */
export function commandRun(
  command: string,
  subject: Subject,
  at: string,
  result: Record<string, unknown> = {},
): RunEvent {
  sequence += 1;
  return {
    id: `c${sequence}`,
    run: `r${sequence}`,
    at,
    v: 1,
    repo: 'o/r',
    subject,
    version: 'h',
    kind: 'command/run',
    payload: { command, args: [], code: 0, envelope: { result } },
  };
}

/** A review `agent/report` on a pull request whose report gave this risk level. */
export function reviewReport(number: number, at: string, level: string): RunEvent {
  sequence += 1;
  const run = {
    agent: 'claude',
    rounds: 1,
    durationMs: 1,
    usage: { inputTokens: 1, outputTokens: 1 },
  };
  const report = {
    task: { id: 't', kind: 'review' },
    run,
    result: { risk: { level, riskiest: [] } },
  };
  return {
    id: `a${sequence}`,
    run: `r${sequence}`,
    at,
    v: 1,
    repo: 'o/r',
    subject: { kind: 'pull', number },
    version: 'h',
    kind: 'agent/report',
    payload: { stage: 'review', agent: 'claude', outcome: 'ran', reports: [report] },
  } as unknown as RunEvent;
}

export const pull = (number: number) => ({ kind: 'pull' as const, number });
