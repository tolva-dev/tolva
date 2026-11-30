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
