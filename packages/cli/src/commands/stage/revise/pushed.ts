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
import { pickAgents } from '@tolva/runtime/agents.ts';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { intentRules } from '@tolva/runtime/config/intents.ts';
import { editEvents } from '@tolva/runtime/edits/events.ts';
import { ciFailedLogs } from '@tolva/runtime/forge/ci-logs.ts';
import type { AnyEdit } from '@tolva/runtime/edits/outcome.ts';
import { taskBudgets } from '@tolva/runtime/limits/budget.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';
import type { WriteAccess } from '@tolva/runtime/writer/access.ts';
import { throwFailure, type Written } from '@tolva/runtime/writer/writer.ts';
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

/** Reads the redacted CI job logs of the failing checks on a head. */
export type LogReader = typeof ciFailedLogs;

/** What Revise needs besides the pull request: its agent, and the logs of the failing checks. */
export interface RepairDeps {
  repairAgent: RepairAgent;
  readLogs: LogReader;
  /** The names of the failing checks on the head. */
  checks: readonly string[];
  /** The base commit the snapshot saw, which the comment's marker names. */
  base?: string;
  /** How many base commits the head lacked. */
  behind?: number;
}

export interface Repaired {
  repair: string;
  reason: string;
  effects: Effect[];
  checks?: readonly string[];
  /** The checks whose CI job logs the agent was given. */
  logs?: string[];
  /** How many base commits the head lacked when Revise brought the base in. */
  behind?: number;
}

/** Prepares a repair locally, then pushes it with a lease on the head, reports it, and escalates conflicts. */
export async function applyPush(
  ctx: CommandContext,
  { view, writer }: WriteAccess,
  pull: PullRequestDetails,
  mode: PushMode,
  { repairAgent, readLogs, checks, base, behind }: RepairDeps,
): Promise<Repaired> {
  const settings = ctx.config.repo?.revise ?? {};
  const { agents, ecosystems, forges } = await loadRegistry(ctx);
  const fixing = mode === 'fix' ? checks : [];
  const failing = mode === 'merge' ? [] : checks;
  const logs = fixing.length > 0 ? await readLogs(ctx, view, pull.headSha, fixing) : [];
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
    checks: fixing,
    logs,
  });
  if (prepared.edit) recordEdit(ctx, slugOf(view.repo), pull, prepared.edit.edit);
  const context = { checks: failing, ...(base && { base }), ...(behind && { behind }) };
  const records = await writer.write(
    pushWrites(pull, mode, prepared, intentRules(ctx.config), context),
  );
  throwFailure(records);
  const read = prepared.logs ? { logs: prepared.logs } : {};
  const updated = mode === 'update' && behind ? { behind } : {};
  const effects = records.map(writeEffect);
  return { ...repairOf(prepared, records), effects, checks: failing, ...read, ...updated };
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
