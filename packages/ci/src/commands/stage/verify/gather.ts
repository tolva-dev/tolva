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
  const source = await gatherSource(ctx, forge, number, agentsFor);
  const measurements = await measureHead(ctx, source, modules);
  const behavior = await verifyBehavior(ctx, forge, number, source, measurements.files);
  const scope = await assessScope(ctx, source, measurements.files, modules);
  const judgement = await gatherJudgement(ctx, forge, number, {
    source,
    measurements,
    behavior,
    scope,
  });
  const { pull, head, base, baseHead, compared, origin, agents, bundles } = source;
  const { features, diff, files, quality, patch, api } = measurements;
  const { typed, runtime, checks, skipChecks } = behavior;
  const { transition, summary } = scope;
  const { tradeoff, answers, release, verdicts } = judgement;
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

type Source = Awaited<ReturnType<typeof gatherSource>>;

/** Resolves the pull request, its revisions, and what is needed to compare them. */
async function gatherSource(
  ctx: CommandContext,
  forge: ForgeView,
  number: number,
  agentsFor: AgentPicker,
) {
  const root = ctx.cwd;
  const pull = await forge.pullRequest(number);
  const { head, base, baseHead } = await fetchRevisions(root, number, pull, ctx.env);
  const registry = await loadRegistry(ctx);
  const agents = boundAgents(agentsFor, registry.agents);
  const origin = originOf(pull, registry.bots, forge.repo);
  const candidate = candidateOf(pull, forge.repo);
  const baseline = await releaseBase(root, candidate, base);
  const compared = baseline.commit;
  const isTest = testFiles(registry.ecosystems);
  const artifacts = await headArtifacts(ctx, forge, head);
  const bundles = await changeBundles(ctx, forge, compared);
  return {
    ...{ pull, head, base, baseHead, registry, agents, origin },
    ...{ candidate, baseline, compared, isTest, artifacts, bundles },
  };
}

/** Measures the change: quality, API, gains, the diff, and patch coverage. */
async function measureHead(ctx: CommandContext, source: Source, modules: Module[]) {
  const root = ctx.cwd;
  const { head, base, compared, origin, registry, isTest, artifacts, bundles } = source;
  const measured = await measureChange(
    root,
    { head, base: compared, origin, artifacts, ...bundles },
    modules,
    ctx,
    isTest,
  );
  const { features } = measured;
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
  const { baseWeights } = measured;
  return { features, baseWeights, api, gains, diff, files, quality, patch };
}

/** Classifies the pull request, runs runtime verification, and waits for its checks. */
async function verifyBehavior(
  ctx: CommandContext,
  forge: ForgeView,
  number: number,
  source: Source,
  files: ReturnType<typeof parseUnifiedDiff>,
) {
  const root = ctx.cwd;
  const { pull, head, base, baseHead, compared, origin, registry, agents, isTest } = source;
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
  return { change, typed, runtime, checks, skipChecks };
}

/** Sizes the change against its budget and finds the areas it touches. */
async function assessScope(
  ctx: CommandContext,
  source: Source,
  files: ReturnType<typeof parseUnifiedDiff>,
  modules: Module[],
) {
  const root = ctx.cwd;
  const { head, base, baseHead, origin, registry, isTest } = source;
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
  return { transition, summary, areas };
}

/** Weighs the tradeoff, reads the verdict answers, and checks a release candidate. */
async function gatherJudgement(
  ctx: CommandContext,
  forge: ForgeView,
  number: number,
  gathered: {
    source: Source;
    measurements: Awaited<ReturnType<typeof measureHead>>;
    behavior: Awaited<ReturnType<typeof verifyBehavior>>;
    scope: Awaited<ReturnType<typeof assessScope>>;
  },
) {
  const { pull, head, registry, origin, candidate, baseline } = gathered.source;
  const { features, baseWeights, api, gains, patch } = gathered.measurements;
  const { change, typed } = gathered.behavior;
  const { summary, areas } = gathered.scope;
  const tradeoff = tradeoffInput({
    policy: ctx.config.repo?.verify?.tradeoff,
    weights: baseWeights,
    workType: typed?.classification.workType,
    rule: change.improveRule,
    claimed: origin === 'improve' ? parseImproveMarker(pull.body) : undefined,
    summary,
    patch,
    api,
    gains: withClaims(gains, features),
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
  return { tradeoff, answers, release, verdicts };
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
