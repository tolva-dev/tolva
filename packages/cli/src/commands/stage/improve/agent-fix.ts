import type { Agent, EditOutcome } from '@tolva/agents';
import { repositorySubject, type IntentRules, type RecipeResult } from '@tolva/core';
import { git } from '../../../runtime/git/git.ts';
import { taskBudget } from '../../../runtime/limits/budget.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { bindAgent, stepEdit } from '../../../runtime/recipes/agent.ts';
import { runRecipe, type Attempt } from '../../../runtime/recipes/run.ts';
import { editAttempts } from '../../../runtime/recipes/attempts/edit-run.ts';
import { collectAttempts, recipeResultOf } from '../../../runtime/recipes/evidence/collect.ts';
import { withinWork, workSpend } from '../../../runtime/limits/work.ts';
import { recipeOf } from '../../../runtime/recipes/select.ts';
import { recipeSettings, withWorkType } from '../../../runtime/recipes/settings.ts';
import { blockedDetail, declinedDetail } from '../../../runtime/edits/notes.ts';
import { screenedIntents } from '../../../runtime/edits/outcome.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { checkFix, signalProbe, type CheckContext, type Fixed } from './fix-checks.ts';
import type { Measurement } from './fix-outcome.ts';
import { fixTask } from './fix-task.ts';
import type { Candidate } from './select.ts';

export type FixEdit = EditOutcome<'fix-signals', Fixed>;

interface Suppress {
  fingerprint: string;
  reason: string;
}

/** The work type of a rule's findings. */
export const fixType = 'signal-fix';

export type FixOutcome =
  | {
      ok: true;
      resolved: string[];
      files: string[];
      measurement?: Measurement;
      edit?: FixEdit;
      evidence?: RecipeResult;
    }
  | {
      ok: false;
      outcome: 'unfixed' | 'refused' | 'blocked' | 'declined';
      detail: string;
      /** The fingerprints a blocked or declined agent asked to suppress, screened by the rules. */
      suppress?: Suppress[];
      evidence?: RecipeResult;
    };

export interface FixContext extends CheckContext {
  agent: Agent;
  repository: string;
}

/**
 * Sends the candidate's findings as a `fix-signals` task; the checks decide, and a partial fix is
 * asked again in the same session with the findings that are left while rounds remain. It runs
 * the built-in `improve-fix` recipe with the work type's guidance, its configured attempt
 * strategy, and its budget over every attempt.
 */
export async function fixByAgent(
  path: string,
  candidate: Candidate,
  context: FixContext,
): Promise<FixOutcome> {
  const head = (await git(path, ['rev-parse', 'HEAD'])).trim();
  const work = { repo: context.repository, work: 'improve' };
  const settings = recipeSettings(context.ctx, fixType);
  const subject = { repo: context.repository, subject: repositorySubject, version: head };
  const scope = { ...subject, stage: 'improve', rules: intentRules(context.ctx.config) };
  const collected = collectAttempts(context.ctx.events.record);
  const { record } = collected;
  const spend = workSpend(context.ctx, work, settings.budget);
  const { isTest } = context;
  const signals = signalProbe(context.ctx, context.modules);
  const attempts = editAttempts({
    path,
    base: head,
    settings,
    scope,
    record,
    work: spend,
    isTest,
    signals,
    checkout: context.ctx.cwd,
  });
  const fix = async (_steps: unknown, attempt?: Attempt) => {
    const cwd = await attempts.cwd(attempt);
    const budget = withinWork(taskBudget(context.ctx, 'fix-signals', work), spend.left());
    const task = withWorkType(
      fixTask(candidate, { repository: context.repository, head }, budget),
      settings,
    );
    const check = () => checkFix(cwd, candidate, context);
    return bindAgent({ agent: context.agent, task, cwd, check, scope });
  };
  const outcome = await runRecipe(recipeOf(builtins, 'improve-fix'), {
    agents: { fix },
    record,
    attempt: attempts.attempt,
  });
  const [step] = outcome.steps;
  if (!step?.output) return { ok: false, outcome: 'unfixed', detail: step?.detail ?? 'not run' };
  const meta = { stage: 'improve', workType: fixType, test: context.test, calls: 'repository' };
  const evidence = recipeResultOf(outcome, collected.attempts(), meta);
  const edit = stepEdit<'fix-signals', Fixed>(outcome, 'fix');
  return withEvidence(fixOutcome(edit, scope.rules), evidence);
}

function withEvidence(fixed: FixOutcome, evidence: RecipeResult): FixOutcome {
  return { ...fixed, evidence };
}

/** The outcome of a `fix-signals` edit: its checked value, or why it opened nothing. */
export function fixOutcome(edit: FixEdit, rules: IntentRules): FixOutcome {
  if (edit.status === 'passed') return { ok: true, ...edit.value, edit };
  if (edit.status === 'rejected')
    return { ok: false, outcome: edit.refused ? 'refused' : 'unfixed', detail: edit.detail };
  if (edit.status === 'failed') return { ok: false, outcome: 'unfixed', detail: edit.detail };
  const suppress = suppressedBy(edit, rules);
  if (edit.status === 'blocked')
    return { ok: false, outcome: 'blocked', detail: blockedDetail(edit.report), suppress };
  return { ok: false, outcome: 'declined', detail: declinedDetail(edit.report), suppress };
}

function suppressedBy(edit: FixEdit, rules: IntentRules): Suppress[] {
  return screenedIntents(edit, rules).record.flatMap((intent) =>
    intent.kind === 'suppress' ? [{ fingerprint: intent.fingerprint, reason: intent.reason }] : [],
  );
}
