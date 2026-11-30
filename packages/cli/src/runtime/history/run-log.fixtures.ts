import type { RunEvent } from '@tolva/core';
import { ulid } from './ulid.ts';

/** A `command/run` event as the daemon records it. */
export function commandRun(run: {
  at: string;
  repo: string;
  pull?: number;
  command: string;
  code: number;
  envelope?: unknown;
}): RunEvent {
  const id = ulid(Date.parse(run.at));
  return {
    id,
    run: id,
    at: run.at,
    repo: run.repo,
    subject: run.pull === undefined ? { kind: 'repository' } : { kind: 'pull', number: run.pull },
    version: null,
    kind: 'command/run',
    v: 1,
    payload: { command: run.command, args: [], code: run.code, envelope: run.envelope ?? {} },
  };
}

/** An `indicator/value` event: of the repository at a commit, or of a pull request head. */
export function indicatorValue(value: {
  at: string;
  repo: string;
  commit: string;
  indicator: string;
  value: number;
  status?: 'ok' | 'dip' | 'near' | 'breach';
  pull?: number;
}): RunEvent {
  const id = ulid(Date.parse(value.at));
  const subject =
    value.pull === undefined
      ? { kind: 'repository' as const }
      : { kind: 'pull' as const, number: value.pull };
  const { indicator, status = 'ok' } = value;
  return {
    id,
    run: id,
    at: value.at,
    repo: value.repo,
    subject,
    version: value.commit,
    kind: 'indicator/value',
    v: 1,
    payload: { indicator, value: value.value, status, baseStatus: null },
  };
}

/** A `claim/result` event: of the repository at a commit, or of a pull request head. */
export function claimResult(result: {
  at: string;
  repo: string;
  commit: string;
  feature: string;
  claim: string;
  result: 'pass' | 'fail' | 'error';
  side?: 'head' | 'base';
  pull?: number;
}): RunEvent {
  const id = ulid(Date.parse(result.at));
  const subject =
    result.pull === undefined
      ? { kind: 'repository' as const }
      : { kind: 'pull' as const, number: result.pull };
  const { feature, claim, side = 'head' } = result;
  return {
    ...{ id, run: id, at: result.at, repo: result.repo, subject, version: result.commit },
    kind: 'claim/result',
    v: 1,
    payload: { feature, claim, side, result: result.result },
  };
}
