import { runEdit, type Agent, type EditOutcome } from '@tolva/agents';
import { repositorySubject } from '@tolva/core';
import { git } from '../../../runtime/git/git.ts';
import { taskBudget } from '../../../runtime/limits/budget.ts';
import { editEvents } from '../../../runtime/edits/events.ts';
import { blockedDetail, declinedDetail } from '../../../runtime/edits/notes.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { checkFix, type CheckContext, type Fixed } from './fix-checks.ts';
import type { Measurement } from './fix-outcome.ts';
import { fixTask } from './fix-task.ts';
import type { Candidate } from './select.ts';

type FixEdit = EditOutcome<'fix-signals', Fixed>;

export type FixOutcome =
  | { ok: true; resolved: string[]; files: string[]; measurement?: Measurement; edit?: FixEdit }
  | { ok: false; outcome: 'unfixed' | 'refused' | 'blocked' | 'declined'; detail: string };

export interface FixContext extends CheckContext {
  agent: Agent;
  repository: string;
}

/**
 * Sends the candidate's findings as a `fix-signals` task; the checks decide, and a partial fix is
 * asked again in the same session with the findings that are left while rounds remain.
 */
export async function fixByAgent(
  path: string,
  candidate: Candidate,
  context: FixContext,
): Promise<FixOutcome> {
  const head = (await git(path, ['rev-parse', 'HEAD'])).trim();
  const scope = { repo: context.repository, work: 'improve' };
  const budget = taskBudget(context.ctx, 'fix-signals', scope);
  const task = fixTask(candidate, { repository: context.repository, head }, budget);
  const check = () => checkFix(path, candidate, context);
  const edit = await runEdit(context.agent, task, { cwd: path, check });
  const subject = { repo: context.repository, subject: repositorySubject, version: head };
  const rules = intentRules(context.ctx.config);
  editEvents({ ...subject, stage: 'improve', rules }, edit).forEach(context.ctx.events.record);
  return fixOutcome(edit);
}

function fixOutcome(edit: FixEdit): FixOutcome {
  if (edit.status === 'passed') return { ok: true, ...edit.value, edit };
  if (edit.status === 'rejected')
    return { ok: false, outcome: edit.refused ? 'refused' : 'unfixed', detail: edit.detail };
  if (edit.status === 'failed') return { ok: false, outcome: 'unfixed', detail: edit.detail };
  if (edit.status === 'blocked')
    return { ok: false, outcome: 'blocked', detail: blockedDetail(edit.report) };
  return { ok: false, outcome: 'declined', detail: declinedDetail(edit.report) };
}
