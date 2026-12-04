import type { Agent } from '@tolva/agents';
import {
  lockfileNames,
  testFiles,
  writeEffect,
  type AgentRunner,
  type Effect,
  type ForgeProvider,
} from '@tolva/core';
import { commitAuthor, slugOf, type PullRequestDetails } from '@tolva/forge';
import { pickAgents } from '../../../runtime/agents.ts';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { editEvents } from '../../../runtime/edits/events.ts';
import type { AnyEdit } from '../../../runtime/edits/outcome.ts';
import { taskBudgets } from '../../../runtime/limits/budget.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import type { WriteAccess } from '../../../runtime/writer/access.ts';
import { throwFailure, type Written } from '../../../runtime/writer/writer.ts';
import { pushRepair, type PushMode, type PushOutcome } from './push.ts';
import { pushWrites } from './push-writes.ts';

export type RepairAgent = (
  ctx: CommandContext,
  runners: readonly AgentRunner<Agent>[],
  forges?: readonly ForgeProvider[],
) => Agent | undefined;

export const defaultRepairAgent: RepairAgent = (ctx, runners, forges) => {
  try {
    return pickAgents(ctx, runners, forges).reviewer;
  } catch {
    return undefined;
  }
};

export interface Repaired {
  repair: string;
  reason: string;
  effects: Effect[];
}

/** Prepares a repair locally, then pushes it with a lease on the head, reports it, and escalates conflicts. */
export async function applyPush(
  ctx: CommandContext,
  { view, writer }: WriteAccess,
  pull: PullRequestDetails,
  mode: PushMode,
  repairAgent: RepairAgent,
): Promise<Repaired> {
  const settings = ctx.config.repo?.revise ?? {};
  const { agents, ecosystems, forges } = await loadRegistry(ctx);
  const prepared = await pushRepair(ctx.cwd, pull, mode, {
    fix: settings.fix ?? [],
    lockfile: settings.lockfile,
    lockfiles: lockfileNames(ecosystems),
    test: settings.test,
    agent: repairAgent(ctx, agents, forges),
    author: commitAuthor(view.identity),
    isTest: testFiles(ecosystems),
    repository: slugOf(view.repo),
    budgets: taskBudgets(ctx, { repo: slugOf(view.repo), work: 'revise' }),
    env: ctx.env,
  });
  if (prepared.edit) recordEdit(ctx, slugOf(view.repo), pull, prepared.edit.edit);
  const records = await writer.write(pushWrites(pull, mode, prepared, intentRules(ctx.config)));
  throwFailure(records);
  return { ...repairOf(prepared, records), effects: records.map(writeEffect) };
}

function repairOf(prepared: PushOutcome, records: readonly Written[]) {
  if (prepared.outcome !== 'ready') return { repair: prepared.outcome, reason: prepared.detail };
  const pushed = records.find((record) => record.write.kind === 'push');
  if (pushed?.outcome === 'applied' || pushed?.outcome === 'dry-run')
    return { repair: 'push', reason: prepared.detail };
  return { repair: pushed?.outcome ?? 'moved', reason: pushed?.reason ?? 'the branch moved' };
}

function recordEdit(ctx: CommandContext, repo: string, pull: PullRequestDetails, edit: AnyEdit) {
  const scope = { repo, subject: { kind: 'pull' as const, number: pull.number } };
  const rules = intentRules(ctx.config);
  editEvents({ ...scope, version: pull.headSha, stage: 'revise', rules }, edit).forEach(
    ctx.events.record,
  );
}
