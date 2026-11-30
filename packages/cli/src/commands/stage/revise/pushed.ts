import type { Agent } from '@tolva/agents';
import { testFiles, writeEffect, type AgentRunner, type Effect, type Write } from '@tolva/core';
import { commitAuthor, type PullRequestDetails } from '@tolva/forge';
import { pickAgents } from '../../../runtime/agents.ts';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { needsHumanLabel } from '../land/index.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import type { WriteAccess } from '../../../runtime/writer/access.ts';
import { pullWrite } from '../../../runtime/writer/build.ts';
import { throwFailure, type Written } from '../../../runtime/writer/writer.ts';
import { pushRepair, type PushMode, type PushOutcome } from './push.ts';

export type RepairAgent = (
  ctx: CommandContext,
  runners?: AgentRunner<Agent>[],
) => Agent | undefined;

export const defaultRepairAgent: RepairAgent = (ctx, runners) => {
  try {
    return pickAgents(ctx, runners).reviewer;
  } catch {
    return undefined;
  }
};

export interface Repaired {
  repair: string;
  reason: string;
  effects: Effect[];
}

export const reviseSource = { command: 'stage:revise' };

/** Prepares a repair locally, then pushes it with a lease on the head, reports it, and escalates conflicts. */
export async function applyPush(
  ctx: CommandContext,
  { view, writer }: WriteAccess,
  pull: PullRequestDetails,
  mode: PushMode,
  repairAgent: RepairAgent,
): Promise<Repaired> {
  const settings = ctx.config.repo?.revise ?? {};
  const { agents, ecosystems } = await loadRegistry(ctx);
  const prepared = await pushRepair(ctx.cwd, pull, mode, {
    fix: settings.fix ?? [],
    lockfile: settings.lockfile,
    test: settings.test,
    agent: repairAgent(ctx, agents),
    author: commitAuthor(view.identity),
    isTest: testFiles(ecosystems),
  });
  const records = await writer.write(pushWrites(pull, mode, prepared));
  throwFailure(records);
  return { ...repairOf(prepared, records), effects: records.map(writeEffect) };
}

/** The label and the escalation comment that hand a pull request to a person. */
export function escalateWrites(pull: PullRequestDetails, message: string): Write[] {
  const at = { number: pull.number, head: pull.headSha };
  return [
    pullWrite('label', at, { add: [needsHumanLabel], remove: [] }, reviseSource),
    pullWrite('summary-comment', at, { marker: 'revise-escalation', body: message }, reviseSource),
  ];
}

function pushWrites(pull: PullRequestDetails, mode: PushMode, prepared: PushOutcome): Write[] {
  const at = { number: pull.number, head: pull.headSha };
  const lease = { head: pull.headSha, ref: pull.headSha };
  const push =
    prepared.outcome === 'ready' && prepared.sha
      ? [pullWrite('push', at, { branch: pull.headRef, commit: prepared.sha }, reviseSource, lease)]
      : [];
  const body = `tolva revise (${mode}): ${prepared.detail}.`;
  const comment = pullWrite('comment', at, { body, head: pull.headSha }, reviseSource);
  const conflict = `tolva could not resolve the conflict: ${prepared.detail}.`;
  const escalation = prepared.outcome === 'conflict' ? escalateWrites(pull, conflict) : [];
  return [...push, comment, ...escalation];
}

function repairOf(prepared: PushOutcome, records: readonly Written[]) {
  if (prepared.outcome !== 'ready') return { repair: prepared.outcome, reason: prepared.detail };
  const pushed = records.find((record) => record.write.kind === 'push');
  if (pushed?.outcome === 'applied' || pushed?.outcome === 'dry-run')
    return { repair: 'push', reason: prepared.detail };
  return { repair: pushed?.outcome ?? 'moved', reason: pushed?.reason ?? 'the branch moved' };
}
