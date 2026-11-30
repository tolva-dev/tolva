import {
  runtimeResultEvents,
  type EventReader,
  type MeasurementScope,
  type RunEvent,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { runtimeAt } from '../../stage/verify/runtime/revision.ts';

/** Whether this run recorded the commit's runtime results, or found them recorded already. */
export type RuntimeRecord = 'recorded' | 'already-recorded';

/** The most recent events of each kind read to tell whether a commit has runtime results. */
const recentLimit = 50;

/**
 * With `--runtime`, runs the claim cases and smoke checks of the recorded default-branch commit and
 * records their results for it, which `operate:features` and `feature:promote` read; skipped when
 * the commit already has them. Only merged code runs, so `--runtime` is the opt-in.
 */
export async function recordRuntime(
  ctx: CommandContext,
  scope: MeasurementScope,
): Promise<RuntimeRecord | undefined> {
  if (ctx.values.runtime !== true || scope.version === null) return undefined;
  if (hasRuntimeResults(ctx.events.query, scope.repo, scope.version)) return 'already-recorded';
  const results = await runtimeAt(ctx, scope.version);
  runtimeResultEvents(scope, results).forEach(ctx.events.record);
  return 'recorded';
}

/**
 * Whether the run log holds runtime results for the commit: its `claim/result` or `smoke/result`
 * events, or an earlier record run that recorded them (a commit that declares no checks has none).
 */
export function hasRuntimeResults(read: EventReader, repo: string, commit: string): boolean {
  const recent = (kind: 'claim/result' | 'smoke/result' | 'command/run') =>
    read({ repo, kind, subject: 'repository', limit: recentLimit });
  const results = [...recent('claim/result'), ...recent('smoke/result')];
  const runs = recent('command/run').filter(recordedRuntime);
  return [...results, ...runs].some((event) => event.version === commit);
}

/** A `quality:record` run whose result says it recorded the commit's runtime results. */
export function recordedRuntime(event: RunEvent): boolean {
  if (event.kind !== 'command/run' || event.payload.command !== 'quality:record') return false;
  const envelope = event.payload.envelope as { result?: { runtime?: unknown } } | null;
  return envelope?.result?.runtime === 'recorded';
}
