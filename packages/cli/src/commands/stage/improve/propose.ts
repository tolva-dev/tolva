import { writeEffect } from '@tolva/core';
import { commitAuthor, slugOf } from '@tolva/forge';
import { intentRules } from '@tolva/runtime/config/intents.ts';
import { commitOn } from '@tolva/runtime/git/git-commit.ts';
import { remoteBranch } from '@tolva/runtime/git/remote-branch.ts';
import { recipeResultEvent } from '@tolva/runtime/recipes/evidence/collect.ts';
import { proposalWrites, proposedBy } from '@tolva/runtime/writer/proposal.ts';
import type { FixOutcome } from './agent-fix.ts';
import type { Applied, ApplyContext } from './apply.ts';
import { afterValue, improveBody, improveTitle, withMeasurement } from './body.ts';
import { fileDifferences } from '@tolva/ci/commands/stage/verify/runtime/difference-ideas.ts';
import { throwFailure } from '@tolva/runtime/writer/writer.ts';
import { guardBehavior, type Guarded } from './guard.ts';
import { agentNotes, postCommentIntents } from './intents.ts';
import { branchFor, type Candidate } from './select.ts';

type Fixed = Extract<FixOutcome, { ok: true }>;
type Refused = Extract<Guarded, { ok: false }>;

/** Commits the fix on the rule's branch and, when its behavior guard passes, proposes it. */
export async function proposeFix(
  path: string,
  candidate: Candidate,
  context: ApplyContext,
  fixed: FixOutcome,
): Promise<Applied> {
  if (!fixed.ok) return { outcome: fixed.outcome, detail: fixed.detail };
  const branch = branchFor(candidate.rule);
  const title = improveTitle(candidate);
  const notes = await notesOf(path, context, fixed);
  const commit = await commitOn(path, branch, title, commitAuthor(context.forge.identity));
  const revisions = { base: `origin/${context.base}`, head: commit };
  const guard = await guardBehavior(context.ctx, revisions, candidate.rule);
  if (!guard.ok) return refused(candidate.rule, guard, context);
  const body = bodyOf(candidate, fixed, withMeasurement(fixed, notes, guard.note));
  const remote = await remoteBranch(path, branch);
  const improve = {
    rule: candidate.rule,
    fingerprints: candidate.signals.map((each) => each.fingerprint),
  };
  const proposal = { branch, commit, remote, base: context.base, title, body, improve };
  return write(proposal, context, fixed);
}

/** A fix the guard refused; each difference is filed as a Build idea when the owner asks. */
async function refused(rule: string, guard: Refused, context: ApplyContext): Promise<Applied> {
  const access = { view: context.forge, writer: context.writer };
  const from = { source: { kind: 'guard', rule } as const, write: { command: 'stage:improve' } };
  const records = await fileDifferences(context.ctx, access, guard.changed, from);
  throwFailure(records);
  return { outcome: 'refused', detail: guard.detail, effects: records.map(writeEffect) };
}

/** The agent's notes on its edit, read before the commit while the edit is still uncommitted. */
async function notesOf(path: string, context: ApplyContext, fixed: Fixed): Promise<string> {
  return fixed.edit ? agentNotes(path, fixed.edit, intentRules(context.ctx.config)) : '';
}

function bodyOf(candidate: Candidate, fixed: Fixed, notes: string): string {
  const signals = candidate.signals.filter((signal) => fixed.resolved.includes(signal.fingerprint));
  return improveBody({ ...candidate, signals }, afterValue(candidate, fixed), notes);
}

async function write(
  proposal: Parameters<typeof proposalWrites>[0],
  context: ApplyContext,
  fixed: Fixed,
): Promise<Applied> {
  const records = await context.writer.write(
    proposalWrites(proposal, { command: 'stage:improve' }),
  );
  const proposed = proposedBy(records);
  const effects = records.map(writeEffect);
  if (proposed.outcome !== 'opened') {
    const outcome = proposed.outcome === 'held' ? 'held' : 'stale';
    return { outcome, detail: proposed.reason, effects };
  }
  await recordOpened(proposed.number, proposal.commit, context, fixed);
  const detail = `opened #${proposed.number}`;
  return { outcome: 'opened', detail, url: proposed.url, files: fixed.files, effects };
}

async function recordOpened(pull: number, commit: string, context: ApplyContext, fixed: Fixed) {
  const repo = slugOf(context.forge.repo);
  if (fixed.evidence)
    context.ctx.events.record(recipeResultEvent(repo, { pull, commit }, fixed.evidence));
  const rules = intentRules(context.ctx.config);
  if (fixed.edit) await postCommentIntents(context.writer, pull, fixed.edit, rules);
}
