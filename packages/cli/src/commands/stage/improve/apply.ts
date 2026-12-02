import type { Agent, RunProcess } from '@tolva/agents';
import {
  repositorySubject,
  writeEffect,
  type Effect,
  type IsTestFile,
  type Module,
} from '@tolva/core';
import { commitAuthor, slugOf, type ForgeView, type GitAuthor } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { botIdentity, git } from '../../../runtime/git/git.ts';
import { remoteBranch } from '../../../runtime/git/remote-branch.ts';
import { recipeResultEvent, recipeResultOn } from '../../../runtime/recipes/evidence/collect.ts';
import { proposalWrites, proposedBy } from '../../../runtime/writer/proposal.ts';
import type { Writer } from '../../../runtime/writer/writer.ts';
import { fixIn } from '../../quality/fix/index.ts';
import { fixByAgent, type FixOutcome } from './agent-fix.ts';
import { changedFiles } from './fix-checks.ts';
import { guardBehavior } from './guard.ts';
import { afterValue, improveBody, improveTitle, withMeasurement } from './body.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { agentNotes, postCommentIntents } from './intents.ts';
import { branchFor, type Candidate } from './select.ts';

export interface Applied {
  outcome: 'opened' | 'held' | 'stale' | Exclude<FixOutcome, { ok: true }>['outcome'];
  detail: string;
  url?: string;
  files?: string[];
  effects?: Effect[];
}

export interface ApplyContext {
  ctx: CommandContext;
  modules: Module[];
  forge: ForgeView;
  writer: Writer;
  base: string;
  agent: Agent | undefined;
  isTest: IsTestFile;
  /** Runs the commands that re-measure a CI artifact; the real process runner when omitted. */
  run?: RunProcess | undefined;
}

/**
 * Fixes the candidate and proposes the fix; the recipe's evidence of a fix that opened no pull
 * request is recorded on the repository, at the commit the fix started from.
 */
export async function applyCandidate(
  path: string,
  candidate: Candidate,
  context: ApplyContext,
): Promise<Applied> {
  const start = (await git(path, ['rev-parse', 'HEAD'])).trim();
  const fixed = await fixCandidate(path, candidate, context);
  const applied = await proposeFix(path, candidate, context, fixed);
  if (applied.outcome !== 'opened' && fixed.evidence) {
    const at = { subject: repositorySubject, version: start };
    context.ctx.events.record(recipeResultOn(slugOf(context.forge.repo), at, fixed.evidence));
  }
  return applied;
}

async function proposeFix(
  path: string,
  candidate: Candidate,
  context: ApplyContext,
  fixed: FixOutcome,
): Promise<Applied> {
  if (!fixed.ok) return { outcome: fixed.outcome, detail: fixed.detail };
  const branch = branchFor(candidate.rule);
  const rules = intentRules(context.ctx.config);
  const notes = fixed.edit ? await agentNotes(path, fixed.edit, rules) : '';
  const title = improveTitle(candidate);
  const commit = await commitOn(path, branch, title, commitAuthor(context.forge.identity));
  const revisions = { base: `origin/${context.base}`, head: commit };
  const guard = await guardBehavior(context.ctx, revisions, candidate.rule);
  if (!guard.ok) return { outcome: 'refused', detail: guard.detail };
  const signals = candidate.signals.filter((signal) => fixed.resolved.includes(signal.fingerprint));
  const improve = {
    rule: candidate.rule,
    fingerprints: candidate.signals.map((each) => each.fingerprint),
  };
  const after = afterValue(candidate, fixed);
  const body = improveBody(
    { ...candidate, signals },
    after,
    withMeasurement(fixed, notes, guard.note),
  );
  const remote = await remoteBranch(path, branch);
  const proposal = { branch, commit, remote, base: context.base, title, body, improve };
  const records = await context.writer.write(
    proposalWrites(proposal, { command: 'stage:improve' }),
  );
  const proposed = proposedBy(records);
  const effects = records.map(writeEffect);
  if (proposed.outcome !== 'opened') {
    const outcome = proposed.outcome === 'held' ? 'held' : 'stale';
    return { outcome, detail: proposed.reason, effects };
  }
  const opened = { pull: proposed.number, commit };
  const repo = slugOf(context.forge.repo);
  if (fixed.evidence) context.ctx.events.record(recipeResultEvent(repo, opened, fixed.evidence));
  if (fixed.edit) await postCommentIntents(context.writer, proposed.number, fixed.edit, rules);
  const detail = `opened #${proposed.number}`;
  return { outcome: 'opened', detail, url: proposed.url, files: fixed.files, effects };
}

async function fixCandidate(
  path: string,
  candidate: Candidate,
  context: ApplyContext,
): Promise<FixOutcome> {
  const { ctx, modules, forge, agent, isTest, run } = context;
  if (candidate.fixer === 'agent') {
    if (!agent) return { ok: false, outcome: 'unfixed', detail: 'no agent is available' };
    return fixByAgent(path, candidate, {
      ctx,
      modules,
      agent,
      repository: slugOf(forge.repo),
      test: ctx.config.repo?.revise?.test,
      isTest,
      run,
    });
  }
  const only = candidate.signals.map((signal) => signal.fingerprint);
  const fixed = await fixIn(path, { ...ctx, dryRun: false }, modules, { forge, only });
  const resolved = fixed.results
    .filter((result) => result.resolved)
    .map((result) => result.fingerprint);
  if (resolved.length === 0)
    return { ok: false, outcome: 'unfixed', detail: 'no signal was resolved by its fix' };
  const files = await changedFiles(path);
  const touched = files.filter(isTest);
  if (touched.length > 0)
    return {
      ok: false,
      outcome: 'refused',
      detail: `the fixes touch tests (${touched.join(', ')})`,
    };
  return { ok: true, resolved, files };
}

/** Commits everything changed in the worktree on `branch` as the forge's identity; the commit. */
export async function commitOn(path: string, branch: string, message: string, author?: GitAuthor) {
  await git(path, ['checkout', '--quiet', '-B', branch]);
  await git(path, ['add', '-A']);
  await git(path, ['-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', message], {
    env: botIdentity(author),
  });
  return (await git(path, ['rev-parse', 'HEAD'])).trim();
}
