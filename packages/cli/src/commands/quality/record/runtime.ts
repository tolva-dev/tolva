import { runtimeResultEvents, type MeasurementScope } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { runtimeAt } from '../../stage/verify/runtime/revision.ts';

/**
 * Runs the claim cases and smoke checks of the recorded default-branch commit and records their
 * results, which `operate:features` shows. Only merged code runs, so `--runtime` is the opt-in.
 */
export async function recordRuntime(ctx: CommandContext, scope: MeasurementScope): Promise<void> {
  if (scope.version === null) return;
  const results = await runtimeAt(ctx, scope.version);
  runtimeResultEvents(scope, results).forEach(ctx.events.record);
}
