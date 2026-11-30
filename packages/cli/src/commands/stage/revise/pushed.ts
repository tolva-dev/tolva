import type { Agent } from '@tolva/agents';
import { testFiles, type AgentRunner } from '@tolva/core';
import { commitAuthor, type Forge, type PullRequestDetails } from '@tolva/forge';
import { pickAgents } from '../../../runtime/agents.ts';
import type { CommandContext, ExitCode } from '../../../runtime/cli/command.ts';
import { needsHumanLabel } from '../land/index.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { pushRepair, type PushMode } from './push.ts';
import { reviseMarker } from './snapshot.ts';

export interface PushedResult {
  result: { number: number; head: string; repair: string; reason: string };
  effects: { kind: string; target: string; applied: boolean; ref?: string }[];
  exitCode: ExitCode;
}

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
  effects: PushedResult['effects'];
}

/** Pushes a repair to the pull request's branch, reports it in a comment, and escalates conflicts. */
export async function applyPush(
  ctx: CommandContext,
  forge: Forge,
  pull: PullRequestDetails,
  mode: PushMode,
  repairAgent: RepairAgent,
): Promise<Repaired> {
  const settings = ctx.config.repo?.revise ?? {};
  const { agents, ecosystems } = await loadRegistry(ctx);
  const outcome = await pushRepair(ctx.cwd, pull, mode, {
    fix: settings.fix ?? [],
    lockfile: settings.lockfile,
    test: settings.test,
    agent: repairAgent(ctx, agents),
    author: commitAuthor(forge.identity),
    isTest: testFiles(ecosystems),
  });
  await forge.comment(
    pull.number,
    `tolva revise (${mode}): ${outcome.detail}.\n\n${reviseMarker(pull.headSha)}`,
  );
  if (outcome.outcome === 'conflict')
    await escalate(forge, pull.number, `tolva could not resolve the conflict: ${outcome.detail}.`);
  const effects = outcome.sha
    ? [{ kind: 'push', target: pull.headRef, applied: true, ref: outcome.sha }]
    : [];
  return {
    repair: outcome.outcome === 'pushed' ? 'push' : outcome.outcome,
    reason: outcome.detail,
    effects,
  };
}

export async function escalate(forge: Forge, number: number, message: string) {
  await forge.addLabels(number, [needsHumanLabel]);
  await forge.upsertComment(number, '<!-- tolva:revise-escalation -->', message);
}
