import { writeEffect, type Action, type Write } from '@tolva/core';
import type { Forge, PullRequestDetails } from '@tolva/forge';
import { exitCodes, type Command, type CommandContext } from '../../../runtime/cli/command.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { basePolicy } from '../../../runtime/config/policy.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { reconcileOnce } from '../../../runtime/stage/reconcile.ts';
import { writeAccess, type WriteAccess } from '../../../runtime/writer/access.ts';
import { pullWrite } from '../../../runtime/writer/build.ts';
import { throwFailure } from '../../../runtime/writer/writer.ts';
import { decideRevise } from './decide.ts';
import { applyPush, defaultRepairAgent, type RepairAgent, type Repaired } from './pushed.ts';
import { escalateWrites, reviseSource } from './push-writes.ts';
import { readRevise, type ReviseSnapshot } from './snapshot.ts';
import { pullSubject, withSubjectLock } from '../../../runtime/locks/subject.ts';

export interface ReviseResult {
  number: number;
  head: string;
  repair: string;
  reason: string;
}

export type ForgeFactory = (
  root: string,
  env: Record<string, string | undefined>,
) => Promise<Forge>;

export function reviseCommand(
  forgeFor: ForgeFactory = originForge,
  repairAgent: RepairAgent = defaultRepairAgent,
) {
  const command: Command<ReviseResult> = {
    name: 'stage:revise',
    aliases: [],
    scope: 'forge',
    summary: 'Repair a pull request: ask bots to rebase, or push fixes where allowed',
    options: {},
    run: (ctx) =>
      withSubjectLock(ctx.env, pullSubject(ctx.positionals[0]), forgeFor, (locked) =>
        revise(ctx, locked, repairAgent),
      ),
    render: (r) => `#${r.number} @ ${r.head.slice(0, 7)}: ${r.repair} (${r.reason})`,
  };
  return command;
}

async function revise(context: CommandContext, forgeFor: ForgeFactory, repairAgent: RepairAgent) {
  const number = Number(context.positionals[0]);
  if (!Number.isInteger(number) || number <= 0)
    throw new CliError('usage: tolva stage:revise <pull request number>');
  const tolva = await forgeFor(context.cwd, context.env);
  const ctx = await basePolicy(context, (await tolva.pullRequest(number)).baseRef);
  const access = writeAccess(ctx, { tolva });
  let seen: ReviseSnapshot | undefined;
  const pass = await reconcileOnce<ReviseSnapshot, Repaired>({
    read: async () => (seen = await readRevise(ctx, access.view, number)),
    decide: decideRevise,
    apply: (action, current) => applyRevise(ctx, access, current, action, repairAgent),
    dryRun: ctx.dryRun,
  });
  const head = seen?.head ?? '';
  const none = (reason: string, exitCode: 0 | 3) => ({
    result: { number, head, repair: 'none', reason },
    effects: [],
    exitCode,
  });
  if (seen?.held) return none(seen.held, exitCodes.waiting);
  if (!pass.result || pass.outcome === 'stale')
    return none(pass.reason, pass.outcome === 'stale' ? exitCodes.waiting : exitCodes.ok);
  const { repair, reason, effects } = pass.result;
  return { result: { number, head, repair, reason }, effects, exitCode: exitCodes.waiting };
}

async function applyRevise(
  ctx: CommandContext,
  access: WriteAccess,
  { pull }: ReviseSnapshot,
  action: Action,
  repairAgent: RepairAgent,
): Promise<Repaired> {
  const mode = action.payload?.push;
  if (mode === 'fix' || mode === 'merge')
    return ctx.dryRun ? plannedPush(pull, action) : applyPush(ctx, access, pull, mode, repairAgent);
  const kind = action.kind === 'escalate' ? 'escalate' : (action.payload?.repair ?? 'comment');
  const records = await access.writer.write(repairWrites(pull, action));
  throwFailure(records);
  return { repair: kind, reason: action.reason, effects: records.map(writeEffect) };
}

/** On a dry run the local repair is not prepared, so there is no commit to push yet. */
function plannedPush(pull: PullRequestDetails, action: Action): Repaired {
  const effects = [{ kind: 'push', target: pull.headRef, applied: false }];
  return { repair: 'push', reason: action.reason, effects };
}

/** An escalation, or the text repair an update bot asked for: its command, passed verbatim. */
function repairWrites(pull: PullRequestDetails, action: Action): Write[] {
  if (action.kind === 'escalate')
    return escalateWrites(
      pull,
      'tolva gave up revising this pull request after repeated attempts.',
    );
  const at = { number: pull.number, head: pull.headSha };
  const text = { body: action.payload?.body ?? '', head: pull.headSha, verbatim: true };
  return action.payload?.repair === 'body'
    ? [pullWrite('pull-body', at, text, reviseSource)]
    : [pullWrite('comment', at, text, reviseSource)];
}
