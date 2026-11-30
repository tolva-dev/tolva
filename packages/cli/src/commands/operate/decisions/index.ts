import { pendingDecisions, type RunEvent } from '@tolva/core';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { openDefaultRunLog, type RunLogOpener } from '../../../runtime/history/run-log.ts';
import { ownerRegistry } from '../../../runtime/plugins.ts';
import { liveDecisions, type OpenEntry, type ViewFactory } from './live.ts';
import { renderDecisions } from './render.ts';

export interface DecisionsView {
  decisions: OpenEntry[];
}

/** The most events of each kind one call reads. */
const eventLimit = 10_000;

export function openDecisionsCommand(
  openLog: RunLogOpener = openDefaultRunLog,
  viewFor: ViewFactory = originForge,
): Command<DecisionsView> {
  return {
    name: 'operate:decisions',
    aliases: [],
    scope: 'read',
    summary: 'Decisions that wait for the owner, from the run log, checked against the forge',
    options: { repo: { type: 'string' } },
    run: async (ctx) => {
      const repo = typeof ctx.values.repo === 'string' ? ctx.values.repo : undefined;
      const pending = pendingDecisions(askedAndResolved(ctx, openLog, repo));
      const { topics } = await ownerRegistry(ctx);
      const decisions = await liveDecisions(ctx, pending, viewFor, topics);
      return { result: { decisions }, effects: [], exitCode: exitCodes.ok };
    },
    render: renderDecisions,
  };
}

function askedAndResolved(
  ctx: Pick<CommandContext, 'env' | 'home'>,
  openLog: RunLogOpener,
  repo: string | undefined,
): RunEvent[] {
  const log = openLog(ctx.env, ctx.home);
  try {
    const kinds = ['decision/asked', 'decision/resolved'] as const;
    return kinds.flatMap((kind) => log.query({ repo, kind, limit: eventLimit }));
  } finally {
    log.close();
  }
}
