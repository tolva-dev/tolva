import { testFiles } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { AgentPicker } from '../../../runtime/agents.ts';
import { exitCodes, type CommandContext } from '../../../runtime/cli/command.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { heldBy } from '../../../runtime/stage/hold.ts';
import { buildRun, ideaArgument } from './build-run.ts';
import { buildImplementations } from './implement.ts';
import type { ImplementRound } from './implement-run.ts';
import { lazy } from './lazy.ts';

/**
 * `stage:build --implement`: implements the next planned issue ready for it, unless a
 * `tolva:hold` stops changes to code.
 */
export async function implement(ctx: CommandContext, tolva: Forge, agentsFor: AgentPicker) {
  const run = await buildRun(ctx, tolva, agentsFor);
  const held = await heldBy(run.forge);
  const view = { base: run.base, ideas: [], implemented: [] as ImplementRound[] };
  if (held) return { result: { ...view, held }, effects: [], exitCode: exitCodes.waiting };
  const isTest = lazy(async () => testFiles((await loadRegistry(ctx)).ecosystems));
  const done = await buildImplementations({ ...run, isTest }, ideaArgument(ctx));
  const result = { ...view, implemented: done.map(({ round }) => round) };
  return { result, effects: done.flatMap(({ effects }) => effects), exitCode: exitCodes.ok };
}

/** One line per planned issue a run looked at. */
export function describeImplementation(round: ImplementRound): string {
  const pull = round.pull ? ` pull #${round.pull}` : '';
  const reason = round.reason ? `: ${round.reason}` : '';
  return `${round.outcome} #${round.issue} (${round.idea}/${round.key})${pull}${reason}`;
}
