import {
  areasOf,
  generatedPaths,
  lockfileNames,
  outsideBudget,
  parseUnifiedDiff,
  testFiles,
  transitionFindings,
  type EffectRule,
  type Module,
} from '@tolva/core';
import { slugOf, type ForgeView, type PullRequestDetails } from '@tolva/forge';
import { boundAgents, type AgentPicker } from '../../../runtime/agents.ts';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { artifactsFrom } from '../../../runtime/forge/artifacts.ts';
import { ciArtifacts } from '../../../runtime/forge/ci-artifacts.ts';
import { CliError } from '../../../runtime/cli/errors.ts';
import { git, gitOrUndefined } from '../../../runtime/git/git.ts';
import { readVerdictAnswers } from '../../../runtime/stage/overrides.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { apiOutcome } from './api.ts';
import { summarizeChange } from './change-summary.ts';
import { ignoreFindings } from './ignores.ts';
import { measureChange } from './measure-change.ts';
import { budgetFor, originOf } from './origin.ts';
import { patchOutcome } from './patch.ts';
import { verifyRuntime } from './runtime/index.ts';
import { caseJudge } from './runtime/judge.ts';
import { selectionChange } from './selection-change.ts';
import { tradeoffInput } from './tradeoff.ts';
import { updateReaders } from '../review/dependency/readers.ts';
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
  const { head, base } = await fetchRevisions(root, number, pull.baseRef, pull.headSha);
  const registry = await loadRegistry(ctx);
  const agents = boundAgents(agentsFor, registry.agents);
  const origin = originOf(pull, registry.bots, forge.repo);
  const candidate = candidateOf(pull, forge.repo);
  const baseline = await releaseBase(root, candidate, base);
  const compared = baseline.commit;
  const isTest = testFiles(registry.ecosystems);
  const local = ctx.values.artifacts;
  const artifacts =
    typeof local === 'string' ? artifactsFrom(ctx.cwd, local) : await ciArtifacts(ctx, forge, head);
  const measured = await measureChange(
    root,
    { head, base: compared, origin, artifacts },
    modules,
    ctx,
    isTest,
  );
  const { quality, features } = measured;
  const api = await apiOutcome(
    ctx,
    { base: compared, head },
    { modules, ecosystems: registry.ecosystems, entries: ctx.config.repo?.api?.entries },
  );
  const diff = await git(root, ['diff', '--no-color', base, head]);
  const files = parseUnifiedDiff(diff);
  const threshold = ctx.config.repo?.verify?.patchCoverage;
  const patch = await patchOutcome(
    files,
    { artifacts, formats: registry.reports },
    measured.headFs,
    threshold,
  );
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
    { policy: `origin/${pull.baseRef}`, head, base: compared },
    change,
    caseJudge(ctx, { repo: slugOf(forge.repo), pull: number, head }, agents, typed?.settings),
    { repo: slugOf(forge.repo), subject: `pull/${number}`, version: head },
  );
  const checks = skipChecks ? [] : await settledChecks(forge, head, waitSeconds(ctx.values.wait));
  const attributes = await gitOrUndefined(root, ['show', `origin/${pull.baseRef}:.gitattributes`]);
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
  const policy = await gitOrUndefined(root, ['rev-parse', `origin/${pull.baseRef}`]);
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
    summary,
    patch,
    api,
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
    diff,
    files,
    summary,
    policy: { ref: pull.baseRef, ...(policy && { sha: policy.trim() }) },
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

function waitSeconds(value: unknown): number {
  if (value === undefined) return 0;
  const seconds = Number(value);
  if (!Number.isFinite(seconds) || seconds < 0)
    throw new CliError('--wait must be a number of seconds');
  return seconds;
}

export async function fetchRevisions(
  root: string,
  number: number,
  baseRef: string,
  expected: string,
) {
  const ref = `refs/tolva/pull/${number}`;
  await git(root, ['fetch', '--quiet', 'origin', `+refs/pull/${number}/head:${ref}`, baseRef]);
  const head = (await git(root, ['rev-parse', ref])).trim();
  if (head !== expected) {
    throw new CliError(`pull request ${number} moved to ${head.slice(0, 7)} while verifying`);
  }
  const base = (await git(root, ['merge-base', `origin/${baseRef}`, head])).trim();
  return { head, base };
}
