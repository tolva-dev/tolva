import type { AgentStep, EventDraft } from '@tolva/core';
import type { StepRun } from '../run.ts';

export const step: AgentStep = {
  id: 'implement',
  type: 'agent',
  summary: 's',
  taskKind: 'implement-plan',
};

export const scope = {
  repo: 'o/r',
  subject: { kind: 'issue' as const, number: 3 },
  version: 'h',
  stage: 'build-implement',
};

/** A step run whose edit cost `costUsd` in one call. */
export function runOf(status: 'passed' | 'failed', costUsd = 1, agent = 'claude'): StepRun {
  const usage = { inputTokens: 1, outputTokens: 1, costUsd };
  return {
    step: 'implement',
    status,
    evidence: [],
    agent,
    output: { rounds: [{ report: { run: { usage } } }] },
  };
}

/** An execute that answers each attempt with the next run, recording the attempts it was asked. */
export function executeOf(runs: StepRun[]) {
  const asked: number[] = [];
  const execute = async (attempt?: { index: number }) => {
    asked.push(attempt?.index ?? -1);
    return { ...(runs[asked.length - 1] as StepRun), ...(attempt && { attempt: attempt.index }) };
  };
  return { execute, asked };
}

/** Collects the events a strategy records. */
export function recorder() {
  const events: EventDraft[] = [];
  return { events, record: (event: EventDraft) => events.push(event) };
}

/** The payload of the only `attempt/result` recorded. */
export function resultOf(events: EventDraft[]) {
  const [result] = events.flatMap((event) =>
    event.kind === 'attempt/result' ? [event.payload] : [],
  );
  return result;
}
