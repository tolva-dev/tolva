import type { Agent, EditOutcome } from '@tolva/agents';
import type { IsTestFile } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { git } from '../../../runtime/git/git.ts';
import { taskBudget } from '../../../runtime/limits/budget.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { bindAgent, stepEdit } from '../../../runtime/recipes/agent.ts';
import { runRecipe } from '../../../runtime/recipes/run.ts';
import { recipeOf } from '../../../runtime/recipes/select.ts';
import { recipeSettings, withWorkType } from '../../../runtime/recipes/settings.ts';
import { attemptVersion, implementWork } from './implement-attempts.ts';
import { checkImplementation, type Implemented } from './implement-checks.ts';
import type { ImplementContext } from './implement-context.ts';
import { implementTask } from './implement-task.ts';

export type ImplementEdit = EditOutcome<'implement-plan', Implemented>;

/** The work type of a planned issue, until classification (#318) gives each its own. */
export const implementType = 'feature-slice';

export interface EditRun {
  ctx: CommandContext;
  repo: string;
  agent: Agent;
  isTest: IsTestFile;
}

/**
 * Sends the planned issue as an `implement-plan` task in the worktree at `path`; the checks
 * decide, and a partial reply or a failing check is asked again in the same session while rounds
 * remain. It runs the built-in `implement` recipe with the work type's guidance; every call is
 * recorded on the planned issue under `build-implement`.
 */
export async function implementIn(
  path: string,
  context: ImplementContext,
  run: EditRun,
): Promise<ImplementEdit> {
  const head = (await git(path, ['rev-parse', 'HEAD'])).trim();
  const budget = taskBudget(run.ctx, 'implement-plan', { repo: run.repo, work: implementWork });
  const settings = recipeSettings(run.ctx, implementType);
  const task = withWorkType(
    implementTask(context, { repository: run.repo, head }, budget),
    settings,
  );
  const test = run.ctx.config.repo?.revise?.test;
  const check = () => checkImplementation(path, { test, isTest: run.isTest });
  const { issue } = context.planned;
  const scope = {
    repo: run.repo,
    subject: { kind: 'issue' as const, number: issue.number },
    version: attemptVersion(issue, head),
    stage: implementWork,
    rules: intentRules(run.ctx.config),
  };
  const implement = bindAgent({ agent: run.agent, task, cwd: path, check, scope });
  const outcome = await runRecipe(recipeOf(builtins, 'implement'), {
    agents: { implement: () => implement },
    record: run.ctx.events.record,
  });
  return stepEdit<'implement-plan', Implemented>(outcome, 'implement');
}
