import { writeEffect, type ReleasePolicy } from '@tolva/core';
import { slugOf, type ForgeView } from '@tolva/forge';
import { boundAgents, type AgentPicker } from '@tolva/runtime/agents.ts';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';
import { typeSettings } from '@tolva/runtime/recipes/classify.ts';
import { recipeSettings } from '@tolva/runtime/recipes/settings.ts';
import type { Registry } from '@tolva/runtime/registry.ts';
import { plannedProposal, proposalWrites, proposedBy } from '@tolva/runtime/writer/proposal.ts';
import type { Writer } from '@tolva/runtime/writer/writer.ts';
import { isReleaseBranch, releaseBranch } from '@tolva/runtime/stage/release-branch.ts';
import { candidateProposal } from './candidate.ts';
import { releaseHistory, type ReleaseHistory } from './history.ts';
import type { Outcome } from './index.ts';
import { draftNotes } from './notes.ts';
import { planCandidate, type CandidatePlan } from './plan.ts';

/** One `stage:release` run: its context, forge, writer, and the base branch's release policy. */
export interface Release {
  ctx: CommandContext;
  forge: ForgeView;
  writer: Writer;
  agentsFor: AgentPicker;
  override?: string | undefined;
  base: string;
  prefix: string;
  changelog: string;
  policy: ReleasePolicy;
}

/** Proposes the next candidate, unless one is open, nothing changed, or the branch is red. */
export async function propose(run: Release): Promise<Outcome> {
  const { ctx, forge } = run;
  const open = (await forge.openPullRequests()).find((pull) => isReleaseBranch(pull, forge.repo));
  if (open) return [{ outcome: 'idle', detail: `release candidate #${open.number} is open` }];
  const history = await releaseHistory(ctx.cwd, `origin/${run.base}`, run.prefix);
  if (history.merged.length === 0)
    return [{ outcome: 'idle', detail: `nothing merged since ${history.tag ?? 'the start'}` }];
  if (await isRed(forge, history.head))
    return [{ outcome: 'waiting', detail: 'the default branch is red' }];
  const registry = await loadRegistry(ctx);
  const plan = await planCandidate(ctx, { ...run, registry, history });
  if (!plan) return [{ outcome: 'refused', detail: unversioned(history) }];
  if (ctx.dryRun) return [plannedView(plan), plannedProposal(releaseBranch)];
  return openCandidate(run, registry, plan);
}

async function openCandidate(
  run: Release,
  registry: Registry,
  plan: CandidatePlan,
): Promise<Outcome> {
  const { ctx, forge } = run;
  const repo = slugOf(forge.repo);
  const prose = await draftNotes(ctx, plan, {
    ...{ repo, head: plan.head, settings: releaseSettings(ctx, registry) },
    agentsFor: boundAgents(run.agentsFor, registry.agents),
  });
  const date = new Date().toISOString().slice(0, 10);
  const where = { root: ctx.cwd, base: run.base, changelog: run.changelog, date };
  const proposal = await candidateProposal(forge, plan, prose, where);
  const records = await run.writer.write(proposalWrites(proposal, { command: 'stage:release' }));
  const proposed = proposedBy(records);
  const effects = records.map(writeEffect);
  if (proposed.outcome !== 'opened')
    return [{ outcome: proposed.outcome, detail: proposed.reason }, effects];
  recordCandidate(
    ctx,
    repo,
    { number: proposed.number, commit: proposal.commit },
    plan,
    prose !== undefined,
  );
  const detail = `opened #${proposed.number} for ${plan.tag}`;
  return [{ outcome: 'opened', detail, version: plan.version, url: proposed.url }, effects];
}

function recordCandidate(
  ctx: CommandContext,
  repo: string,
  pull: { number: number; commit: string },
  plan: CandidatePlan,
  prose: boolean,
) {
  const { version, since, bump, reasons } = plan;
  ctx.events.record({
    ...{ repo, subject: { kind: 'pull', number: pull.number }, version: pull.commit },
    kind: 'release/candidate',
    payload: {
      ...{ version, ...(since && { since }), bump, reasons, prose },
      pulls: plan.entries.map((entry) => entry.pull),
      manifests: plan.manifests.map((manifest) => manifest.bump.file),
    },
  });
}

function releaseSettings(ctx: CommandContext, registry: Pick<Registry, 'workTypes'>) {
  const workType = registry.workTypes.find((each) => each.id === 'release');
  return workType ? typeSettings(ctx, workType) : recipeSettings(ctx, 'release');
}

async function isRed(forge: ForgeView, head: string): Promise<boolean> {
  return (await forge.checks(head)).some((check) => check.conclusion === 'failure');
}

function plannedView(plan: CandidatePlan) {
  const detail = `would propose ${plan.tag} (${plan.bump}) with ${plan.entries.length} pull request(s)`;
  return { outcome: 'planned' as const, detail, version: plan.version };
}

function unversioned(history: ReleaseHistory): string {
  return `the last release ${history.tag ?? ''} is not a semver version; pass --version`;
}
