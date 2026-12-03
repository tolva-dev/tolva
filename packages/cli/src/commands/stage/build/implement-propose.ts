import type { AgentReport } from '@tolva/agents';
import { renderReport, writeEffect, type RecipeResult, type WriteOf } from '@tolva/core';
import { commitAuthor } from '@tolva/forge';
import { intentRules } from '../../../runtime/config/intents.ts';
import { commentWrites } from '../../../runtime/edits/intents.ts';
import { editNotes } from '../../../runtime/edits/notes.ts';
import { shownReport } from '../../../runtime/edits/outcome.ts';
import { remoteBranch } from '../../../runtime/git/remote-branch.ts';
import { recipeResultEvent } from '../../../runtime/recipes/evidence/collect.ts';
import { proposalWrites, proposedBy } from '../../../runtime/writer/proposal.ts';
import { throwFailure } from '../../../runtime/writer/writer.ts';
import { commitOn } from '../../../runtime/git/git-commit.ts';
import { changedFiles } from '../improve/fix-checks.ts';
import type { ImplementContext } from './implement-context.ts';
import type { ImplementEdit } from './implement-edit.ts';
import { implementBody, implementTitle, type Checked } from './implement-pull.ts';
import { idsOf, type Implementation, type ImplementRun } from './implement-run.ts';
import { implementBranch } from './planned-issue.ts';

const source = { command: 'stage:build', action: 'implement' };

/**
 * Commits the passing change on the planned issue's branch and opens its pull request through the
 * writer, then records the recipe's evidence on it and posts the agent's `comment` intents.
 */
export async function proposeImplementation(
  path: string,
  context: ImplementContext,
  { edit, evidence }: { edit: Passed; evidence: RecipeResult },
  run: ImplementRun,
  typed: Checked['typed'],
): Promise<Implementation> {
  const { idea, key } = context.planned;
  const branch = implementBranch(idea, key);
  const { title, body, message } = await pullOf(path, { context, typed, evidence }, edit, run);
  const commit = await commitOn(path, branch, message, commitAuthor(run.forge.identity));
  const remote = await remoteBranch(path, branch);
  const workType = typed.classification.workType;
  const proposal = { branch, commit, remote, base: run.base, title, body, workType };
  const records = await run.writer.write(proposalWrites(proposal, source));
  const proposed = proposedBy(records);
  const effects = records.map(writeEffect);
  const ids = idsOf(context.planned);
  if (proposed.outcome !== 'opened') {
    const outcome = proposed.outcome === 'held' ? 'held' : 'stale';
    return { round: { ...ids, outcome, reason: proposed.reason }, effects };
  }
  run.ctx.events.record(recipeResultEvent(run.repo, { pull: proposed.number, commit }, evidence));
  const commented = await commentIntents(proposed.number, edit, run);
  const round = { ...ids, outcome: 'opened' as const, pull: proposed.number, url: proposed.url };
  return { round, effects: [...effects, ...commented] };
}

/** Tells the planned issue what the agent is blocked on; it is tried again once the issue changes. */
export async function blockedOn(
  context: ImplementContext,
  report: AgentReport,
  run: ImplementRun,
): Promise<Implementation> {
  const shown = renderReport(report);
  const write: WriteOf<'comment'> = {
    subject: { kind: 'issue', number: context.planned.issue.number },
    expected: {},
    as: 'tolva',
    source,
    kind: 'comment',
    payload: { body: blockedComment(shown) },
  };
  const records = await run.writer.write([write]);
  throwFailure(records);
  const reason = `the agent is blocked: ${shown.summary}`;
  return {
    round: { ...idsOf(context.planned), outcome: 'blocked', reason },
    effects: records.map(writeEffect),
  };
}

type Passed = Extract<ImplementEdit, { status: 'passed' }>;

/** The pull request's title and body, and the commit message, from the issue and the edit. */
async function pullOf(
  path: string,
  { context, typed, evidence }: Pick<Checked, 'typed' | 'evidence'> & { context: ImplementContext },
  edit: Passed,
  run: ImplementRun,
) {
  const { issue, idea } = context.planned;
  const notes = editNotes(edit, await changedFiles(path), intentRules(run.ctx.config));
  const claims = (shownReport(edit) as AgentReport<'implement-plan'>).result.claims;
  const test = edit.value.tested ? run.ctx.config.repo?.revise?.test : undefined;
  const title = implementTitle(issue);
  const message = `${title}\n\nCloses #${issue.number}\nRefs #${idea}`;
  return { title, message, body: implementBody(context, claims, { test, notes, typed, evidence }) };
}

/** The agent's `comment` intents the rules allow, on the pull request it just opened. */
async function commentIntents(number: number, edit: Passed, run: ImplementRun) {
  const rules = intentRules(run.ctx.config);
  const comments = commentWrites({ number, head: '' }, edit, { source, rules }, {});
  if (comments.length === 0) return [];
  return (await run.writer.write(comments)).map(writeEffect);
}

/** Pure: what tolva says on a planned issue the agent could not implement. */
export function blockedComment(report: AgentReport): string {
  const blockers = report.blockers.map(({ kind, detail }) => `- ${kind}: ${detail}`);
  return [
    `tolva could not implement this issue: ${report.summary}`,
    ...(blockers.length > 0 ? [['**Blockers**', '', ...blockers].join('\n')] : []),
    'Edit this issue with what is missing; tolva tries again once its text changes.',
  ].join('\n\n');
}
