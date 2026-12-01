import type { Agent, EditOutcome } from '@tolva/agents';
import { repositorySubject } from '@tolva/core';
import { git } from '../../../runtime/git/git.ts';
import { taskBudget } from '../../../runtime/limits/budget.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { bindAgent, stepEdit } from '../../../runtime/recipes/agent.ts';
import { runRecipe } from '../../../runtime/recipes/run.ts';
import { recipeOf } from '../../../runtime/recipes/select.ts';
import { recipeSettings, withWorkType } from '../../../runtime/recipes/settings.ts';
import { blockedDetail, declinedDetail } from '../../../runtime/edits/notes.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { checkFix, type CheckContext, type Fixed } from './fix-checks.ts';
import type { Measurement } from './fix-outcome.ts';
import { fixTask } from './fix-task.ts';
import type { Candidate } from './select.ts';

type FixEdit = EditOutcome<'fix-signals', Fixed>;

/** The work type of a rule's findings. */
export const fixType = 'signal-fix';

export type FixOutcome =
  | { ok: true; resolved: string[]; files: string[]; measurement?: Measurement; edit?: FixEdit }
  | { ok: false; outcome: 'unfixed' | 'refused' | 'blocked' | 'declined'; detail: string };

export interface FixContext extends CheckContext {
  agent: Agent;
  repository: string;
}

/**
 * Sends the candidate's findings as a `fix-signals` task; the checks decide, and a partial fix is
 * asked again in the same session with the findings that are left while rounds remain. It runs
 * the built-in `improve-fix` recipe with the work type's guidance.
 */
export async function fixByAgent(
  path: string,
  candidate: Candidate,
  context: FixContext,
): Promise<FixOutcome> {
  const head = (await git(path, ['rev-parse', 'HEAD'])).trim();
  const budget = taskBudget(context.ctx, 'fix-signals', {
    repo: context.repository,
    work: 'improve',
  });
  const settings = recipeSettings(context.ctx, fixType);
  const task = withWorkType(
    fixTask(candidate, { repository: context.repository, head }, budget),
    settings,
  );
  const check = () => checkFix(path, candidate, context);
  const subject = { repo: context.repository, subject: repositorySubject, version: head };
  const scope = { ...subject, stage: 'improve', rules: intentRules(context.ctx.config) };
  const fix = bindAgent({ agent: context.agent, task, cwd: path, check, scope });
  const outcome = await runRecipe(recipeOf(builtins, 'improve-fix'), {
    agents: { fix: () => fix },
    record: context.ctx.events.record,
  });
  return fixOutcome(stepEdit<'fix-signals', Fixed>(outcome, 'fix'));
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
