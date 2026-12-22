import {
  seriesOf,
  type ArtifactSource,
  type CheckReport,
  type HistoryEntry,
  type Module,
} from '@tolva/core';
import { repositoryPulls, type ForgeView } from '@tolva/forge';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { nodeFileSystem } from '@tolva/runtime/git/filesystem.ts';
import { baseCommit } from '@tolva/runtime/git/fetch.ts';
import { readHistory } from '@tolva/runtime/history/history-store.ts';
import { loadPurpose } from '@tolva/runtime/config/purpose.ts';
import { hotspotsOf } from '@tolva/runtime/tools/hotspots.ts';
import { toolSource } from '@tolva/runtime/tools/local.ts';
import { measure } from '@tolva/ci/commands/quality/check/measure.ts';
import { ciArtifacts } from '@tolva/runtime/forge/ci-artifacts.ts';
import { agentRulesOf, onlyArtifacts, remeasurableIn } from './agent-rules.ts';
import type { Agent } from '@tolva/agents';
import { coolingDown, declinedSince } from './declined.ts';
import { splitCandidates, splitsOf, withoutSplit } from './split.ts';
import { withHotspots } from './hotspots.ts';
import { rankedCandidates } from './rank.ts';
import {
  candidatesOf,
  cooldownStart,
  eligibleOf,
  improveScore,
  type Candidate,
  type PullState,
} from './select.ts';

export interface Inputs {
  base: string;
  pulls: PullState;
  history: HistoryEntry[];
  /** The CI contract artifacts of the base head. */
  artifacts: ArtifactSource;
}

export async function gatherInputs(ctx: CommandContext, forge: ForgeView): Promise<Inputs> {
  const base = await forge.defaultBranch();
  const head = await baseCommit(ctx.cwd, base, ctx.env);
  const [{ open, closed }, history] = await Promise.all([
    repositoryPulls(forge),
    readHistory(ctx.cwd).catch(() => []),
  ]);
  const pulls = { open: open.map((pull) => pull.headRef), closed };
  return { base, pulls, history, artifacts: await ciArtifacts(ctx, forge, head) };
}

export async function planIn(
  path: string,
  inputs: Inputs,
  options: { ctx: CommandContext; modules: Module[]; agent: Agent | undefined; repo: string },
): Promise<{ candidate?: Candidate; score?: number; hotspot?: number; reason?: string }> {
  const { ctx, modules } = options;
  const fs = nodeFileSystem(path);
  const purpose = await loadPurpose(fs);
  const weights = purpose?.weights ?? {};
  const agentRules = agentRulesOf(options.agent ? modules : [], remeasurableIn(ctx.config));
  const tools = toolSource(ctx, path);
  const report = await measure(fs, {
    modules,
    context: ctx,
    history: seriesOf(inputs.history),
    records: inputs.history,
    weights,
    tools,
    artifacts: onlyArtifacts(inputs.artifacts, agentRules.artifacts),
  });
  const settings = {
    wip: ctx.config.repo?.improve?.wip ?? 2,
    cooldownDays: ctx.config.repo?.improve?.cooldownDays ?? 30,
    budgets: ctx.config.repo?.improve?.budgets ?? {},
  };
  const now = new Date();
  const declined = declinedSince(
    ctx.events.query,
    options.repo,
    cooldownStart(now, settings.cooldownDays),
  );
  const splits = splitsOf(declined);
  const ignore = [...(ctx.config.repo?.improve?.ignore ?? []), ...coolingDown(declined)];
  const grouped = candidatesOf(
    withoutIgnored(report, ignore),
    agentRules.briefs,
    agentRules.policies,
  );
  const candidates = withHotspots(
    splitCandidates(grouped, splits),
    await hotspotsOf(modules, tools),
  );
  const chosen = eligibleOf(candidates, withoutSplit(inputs.pulls, splits), settings, now);
  if ('reason' in chosen) return chosen;
  const rank = { ctx, agent: options.agent, repo: options.repo, path, purpose };
  const [candidate] = await rankedCandidates(chosen.eligible, rank);
  if (!candidate) return { reason: 'nothing to improve within the module budgets' };
  const { hotspot } = candidate;
  return { candidate, score: improveScore(candidate), ...(hotspot !== undefined && { hotspot }) };
}

/** The report without the ignored rules and fingerprints, before signals are grouped. */
function withoutIgnored(
  report: CheckReport,
  ignore: { rule?: string | undefined; fingerprint?: string | undefined }[],
): CheckReport {
  const rules = new Set(ignore.flatMap((entry) => (entry.fingerprint ? [] : (entry.rule ?? []))));
  const fingerprints = new Set(ignore.flatMap((entry) => entry.fingerprint ?? []));
  const aspects = report.aspects.map((aspect) => ({
    ...aspect,
    indicators: aspect.indicators
      .filter((indicator) => !rules.has(indicator.id))
      .map((indicator) => ({
        ...indicator,
        signals: indicator.signals.filter((s) => !fingerprints.has(s.fingerprint)),
      })),
  }));
  return { ...report, aspects };
}
