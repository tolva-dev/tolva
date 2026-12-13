import {
  areasOf,
  withClaims,
  generatedPaths,
  lockfileNames,
  outsideBudget,
  parseImproveMarker,
  parseUnifiedDiff,
  scopedToChange,
  testFiles,
  transitionFindings,
  type EffectRule,
  type Module,
} from '@tolva/core';
import { slugOf, type ForgeView, type PullRequestDetails } from '@tolva/forge';
import { boundAgents, type AgentPicker } from '@tolva/runtime/agents.ts';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { changeBundles, headArtifacts } from './bundles.ts';
import { CliError } from '@tolva/runtime/cli/errors.ts';
import { git, gitOrUndefined } from '@tolva/runtime/git/git.ts';
import { fetchOrigin } from '@tolva/runtime/git/fetch.ts';
import { readVerdictAnswers } from '@tolva/runtime/stage/overrides.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';
import { apiOutcome } from './api.ts';
import { gainsOutcome } from './gains.ts';
import { summarizeChange } from './change-summary.ts';
import { ignoreFindings } from './ignores.ts';
import { measureChange } from './measure-change.ts';
import { budgetFor, originOf } from './origin.ts';
import { patchOutcome } from './patch.ts';
import { verifyRuntime } from './runtime/index.ts';
import { caseJudge } from './runtime/judge.ts';
import { secondsOption } from './seconds.ts';
import { selectionChange } from './selection-change.ts';
import { tradeoffInput } from './tradeoff.ts';
import { updateReaders } from '@tolva/runtime/dependencies/readers.ts';
import { candidateOf, releaseBase } from './release/candidate.ts';
import { releaseCheck } from './release/check.ts';
import { classifyPull } from './work-type/classify.ts';
import { countedIgnored } from './work-type/override.ts';
import { pullProfile } from './work-type/profile.ts';

export const statusContext = 'tolva/verify';

export type Change = Awaited<ReturnType<typeof gatherChange>>;

export async function gatherChange(
  ctx: CommandContext,
  forge: ForgeView,
  number: number,
  modules: Module[],
  agentsFor: AgentPicker,
) {
  const root = ctx.cwd;
  const pull = await forge.pullRequest(number);
  const revisions = await fetchRevisions(root, number, pull, ctx.env);
  const { head, base, baseHead } = revisions;
  const registry = await loadRegistry(ctx);
  const agents = boundAgents(agentsFor, registry.agents);
  const origin = originOf(pull, registry.bots, forge.repo);
  const candidate = candidateOf(pull, forge.repo);
  const baseline = await releaseBase(root, candidate, base);
  const compared = baseline.commit;
  const isTest = testFiles(registry.ecosystems);
  const context = { pull, modules, registry, agents, origin, isTest };
  const outcomes = await measureOutcomes(ctx, forge, { head, base, compared }, context);
  const { bundles, measured, api, diff, files, quality, patch } = outcomes;
  const { features } = measured;
  const classified = await classifiedChange(
    ctx,
    forge,
    { number, ...revisions, compared },
    { ...context, files },
  );
  const { skipChecks, typed, runtime, checks } = classified;
  const { transition, summary, areas, tradeoff } = await changeFindings(ctx, revisions, context, {
    outcomes,
    classified,
  });
  const answers = await readVerdictAnswers(forge, number, head);
  const release = await releaseCheck(
    ctx,
    candidate,
    head,
    registry.ecosystems,
    baseline.tagMissing,
  );
  const verdicts = {
    rules: (ctx.config.repo?.verdicts ?? []) as EffectRule[],
    context: { origin, areas },
    head,
    overrides: answers.overrides,
  };
  return {
    pull: pull as PullRequestDetails,
    head,
    base,
    ...(compared !== base && { compared }),
    origin,
    ...(bundles.baseline && { baseline: bundles.baseline }),
    diff,
    files,
    summary,
    policy: { ref: pull.baseRef, sha: baseHead },
    ignoredAnswers: countedIgnored(answers.ignored),
    typed,
    agents,
    decisionEvents: answers.events,
    runtimeResults: runtime.results,
    inputs: {
      quality,
      checks,
      transition,
      features,
      skipChecks,
      verdicts,
      tradeoff,
      api,
      ...(release && { release }),
      ...(patch && { patchCoverage: patch }),
      ...runtime.outcomes,
    },
  };
}

type Pull = Awaited<ReturnType<ForgeView['pullRequest']>>;

interface GatherContext {
  pull: Pull;
  modules: Module[];
  registry: Awaited<ReturnType<typeof loadRegistry>>;
  agents: ReturnType<typeof boundAgents>;
  origin: ReturnType<typeof originOf>;
  isTest: ReturnType<typeof testFiles>;
}

type Revisions = Awaited<ReturnType<typeof fetchRevisions>>;

type Files = ReturnType<typeof parseUnifiedDiff>;

/** Measures the change against the compared base: quality, API, gains, the diff, patch coverage. */
async function measureOutcomes(
  ctx: CommandContext,
  forge: ForgeView,
  { head, base, compared }: { head: string; base: string; compared: string },
  { modules, registry, origin, isTest }: GatherContext,
) {
  const root = ctx.cwd;
  const artifacts = await headArtifacts(ctx, forge, head);
  const bundles = await changeBundles(ctx, forge, compared);
  const measured = await measureChange(
    root,
    { head, base: compared, origin, artifacts, ...bundles },
    modules,
    ctx,
    isTest,
  );
  const api = await apiOutcome(
    ctx,
    { base: compared, head },
    {
      ...{ modules, ecosystems: registry.ecosystems, entries: ctx.config.repo?.api?.entries },
      bundles,
    },
  );
  const gains = await gainsOutcome(
    ctx,
    { base: compared, head },
    { modules, ecosystems: registry.ecosystems, bundles },
  );
  const diff = await git(root, ['diff', '--no-color', base, head]);
  const files = parseUnifiedDiff(diff);
  const quality = scopedToChange(
    measured.quality,
    files.map((file) => file.path),
  );
  const threshold = ctx.config.repo?.verify?.patchCoverage;
  const patch = await patchOutcome(
    files,
    { artifacts, formats: registry.reports },
    measured.headFs,
    threshold,
  );
  return { bundles, measured, api, gains, diff, files, quality, patch };
}

/** Classifies the pull request, runs its runtime cases, and waits for the other checks. */
async function classifiedChange(
  ctx: CommandContext,
  forge: ForgeView,
  { number, head, base, baseHead, compared }: Revisions & { number: number; compared: string },
  { pull, registry, agents, origin, isTest, files }: GatherContext & { files: Files },
) {
  const root = ctx.cwd;
  const readers = updateReaders(registry);
  const change = await selectionChange(origin, pull, {
    files,
    revisions: { root, base, head },
    readers,
  });
  const skipChecks = ctx.values.ci === true;
  const typed = await classifyPull({
    ...{ ctx, forge, registry, pull, head },
    profile: pullProfile(pull, change, files, isTest),
    ...(!skipChecks && { agentsFor: agents }),
  });
  const runtime = await verifyRuntime(
    ctx,
    { policy: baseHead, head, base: compared },
    change,
    caseJudge(ctx, { repo: slugOf(forge.repo), pull: number, head }, agents, typed?.settings),
    { repo: slugOf(forge.repo), subject: `pull/${number}`, version: head },
  );
  const checks = skipChecks
    ? []
    : await settledChecks(forge, head, secondsOption(ctx.values.wait, '--wait', 0));
  return { change, skipChecks, typed, runtime, checks };
}

/** The change's transition findings, its summary, the areas it touches, and its tradeoff input. */
async function changeFindings(
  ctx: CommandContext,
  { head, base, baseHead }: Revisions,
  { pull, modules, registry, origin, isTest }: GatherContext,
  {
    outcomes: { measured, api, gains, files, patch },
    classified: { change, typed },
  }: {
    outcomes: Awaited<ReturnType<typeof measureOutcomes>>;
    classified: Awaited<ReturnType<typeof classifiedChange>>;
  },
) {
  const root = ctx.cwd;
  const { features } = measured;
  const attributes = await gitOrUndefined(root, ['show', `${baseHead}:.gitattributes`]);
  const budget = budgetFor(origin, ctx.config.repo?.verify?.budget);
  const lockfiles = lockfileNames(registry.ecosystems);
  const outside = outsideBudget(attributes, lockfiles, isTest);
  const transition = [
    ...transitionFindings(files, budget, isTest, outside),
    ...(await ignoreFindings(root, { base, head }, files, {
      modules,
      ...(ctx.config.repo?.modules && { config: ctx.config.repo.modules }),
    })),
  ];
  const configured = ctx.config.repo?.areas;
  const summary = summarizeChange(
    files,
    { generated: generatedPaths(attributes, lockfiles), outside, test: isTest },
    budget,
    configured,
  );
  const areas = configured
    ? areasOf(
        files.map((file) => file.path),
        configured,
      )
    : [];
  const tradeoff = tradeoffInput({
    policy: ctx.config.repo?.verify?.tradeoff,
    weights: measured.baseWeights,
    workType: typed?.classification.workType,
    rule: change.improveRule,
    claimed: origin === 'improve' ? parseImproveMarker(pull.body) : undefined,
    summary,
    patch,
    api,
    gains: withClaims(gains, features),
  });
  return { transition, summary, areas, tradeoff };
}

const pollSeconds = 15;

async function settledChecks(forge: ForgeView, head: string, wait: number) {
  const deadline = Date.now() + wait * 1000;
  for (;;) {
    const checks = (await forge.checks(head)).filter((check) => check.name !== statusContext);
    if (!checks.some((check) => check.conclusion === 'pending') || Date.now() >= deadline)
      return checks;
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(pollSeconds * 1000, deadline - Date.now())),
    );
  }
}

/**
 * Fetches the pull request's head and base under the clone's ref lock, and resolves the base branch
 * to its commit once: everything after reads that commit, never the moving `origin/<base>`.
 */
export async function fetchRevisions(
  root: string,
  number: number,
  { baseRef, headSha }: { baseRef: string; headSha: string },
  env?: Record<string, string | undefined>,
) {
  const ref = `refs/tolva/pull/${number}`;
  await fetchOrigin(root, [`+refs/pull/${number}/head:${ref}`, baseRef], env ? { env } : {});
  const head = (await git(root, ['rev-parse', ref])).trim();
  if (head !== headSha) {
    throw new CliError(`pull request ${number} moved to ${head.slice(0, 7)} while verifying`);
  }
  const baseHead = (
    await git(root, ['rev-parse', '--verify', `origin/${baseRef}^{commit}`])
  ).trim();
  const base = (await git(root, ['merge-base', baseHead, head])).trim();
  return { head, base, baseHead };
}
