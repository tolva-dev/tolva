import { seriesOf, type HistoryEntry, type Module } from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { git } from '../../../runtime/git/git.ts';
import { readHistory } from '../../../runtime/history/history-store.ts';
import { loadPurpose } from '../../../runtime/config/purpose.ts';
import { toolSource } from '../../../runtime/tools/local.ts';
import { measure } from '../../quality/check/measure.ts';
import type { Agent } from '@tolva/agents';
import { rankedCandidates } from './rank.ts';
import {
  candidatesOf,
  eligibleOf,
  improveScore,
  type Candidate,
  type PullState,
} from './select.ts';

export interface Inputs {
  base: string;
  pulls: PullState;
  history: HistoryEntry[];
}

export async function gatherInputs(ctx: CommandContext, forge: ForgeView): Promise<Inputs> {
  const base = await forge.defaultBranch();
  await git(ctx.cwd, ['fetch', '--quiet', 'origin', base]);
  const [open, closed, history] = await Promise.all([
    forge.openPullRequests(),
    forge.closedPullRequests(),
    readHistory(ctx.cwd).catch(() => []),
  ]);
  return { base, pulls: { open: open.map((pull) => pull.headRef), closed }, history };
}

export async function planIn(
  path: string,
  inputs: Inputs,
  options: { ctx: CommandContext; modules: Module[]; agent: Agent | undefined; repo: string },
): Promise<{ candidate?: Candidate; score?: number; reason?: string }> {
  const { ctx, modules } = options;
  const fs = nodeFileSystem(path);
  const purpose = await loadPurpose(fs);
  const weights = purpose?.weights ?? {};
  const report = await measure(fs, {
    modules,
    context: ctx,
    history: seriesOf(inputs.history),
    records: inputs.history,
    weights,
    tools: toolSource(ctx, path),
  });
  const settings = {
    wip: ctx.config.repo?.improve?.wip ?? 2,
    cooldownDays: ctx.config.repo?.improve?.cooldownDays ?? 30,
    budgets: ctx.config.repo?.improve?.budgets ?? {},
  };
  const briefs = options.agent ? briefsOf(modules) : new Map<string, string>();
  const candidates = withoutIgnored(
    candidatesOf(report, briefs),
    ctx.config.repo?.improve?.ignore ?? [],
  );
  const chosen = eligibleOf(candidates, inputs.pulls, settings, new Date());
  if ('reason' in chosen) return chosen;
  const rank = { ctx, agent: options.agent, repo: options.repo, path, purpose };
  const [candidate] = await rankedCandidates(chosen.eligible, rank);
  if (!candidate) return { reason: 'nothing to improve within the module budgets' };
  return { candidate, score: improveScore(candidate) };
}

function withoutIgnored(
  candidates: Candidate[],
  ignore: { rule?: string | undefined; fingerprint?: string | undefined }[],
) {
  const rules = new Set(ignore.flatMap((entry) => (entry.fingerprint ? [] : (entry.rule ?? []))));
  const fingerprints = new Set(ignore.flatMap((entry) => entry.fingerprint ?? []));
  return candidates
    .filter((candidate) => !rules.has(candidate.rule))
    .map((candidate) => ({
      ...candidate,
      signals: candidate.signals.filter((s) => !fingerprints.has(s.fingerprint)),
    }))
    .filter((candidate) => candidate.signals.length > 0);
}

function briefsOf(modules: Module[]): Map<string, string> {
  return new Map(
    modules.flatMap((module) =>
      module.rules.flatMap((rule) => (rule.brief ? [[rule.id, rule.brief] as const] : [])),
    ),
  );
}
