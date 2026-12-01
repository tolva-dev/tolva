import type { Agent, EditOutcome } from '@tolva/agents';
import type { AgentChoice } from '../../../runtime/agents.ts';
import type { IsTestFile } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { git } from '../../../runtime/git/git.ts';
import { taskBudget } from '../../../runtime/limits/budget.ts';
import { withinWork, workSpend } from '../../../runtime/limits/work.ts';
import { editAttempts } from '../../../runtime/recipes/attempts/edit-run.ts';
import { worktreeProbes } from '../../../runtime/recipes/probes.ts';
import { runRecipe, type RecipeOutcome } from '../../../runtime/recipes/run.ts';
import { attemptVersion, implementWork } from './implement-attempts.ts';
import { bindSteps } from './implement-bindings.ts';
import type { Classified } from './implement-classify.ts';
import type { Implemented } from './implement-checks.ts';
import type { ImplementContext } from './implement-context.ts';

/** How an implementation ended: the last agent step's edit, or the gate that stopped it. */
export type ImplementEdit =
  | EditOutcome<'implement-plan', Implemented>
  | Exclude<EditOutcome<'reproduce-bug', unknown>, { status: 'passed' }>;

export interface EditRun {
  ctx: CommandContext;
  repo: string;
  /** The agent a task kind's recipe choice names, else the picked one. */
  agent(choice?: AgentChoice): Agent;
  isTest: IsTestFile;
}

/**
 * Runs the recipe of the planned issue's work type in the worktree at `path`: each agent step is
 * its kind's task with the work type's guidance, run by the agent the work type's settings name
 * for that kind, and decided by its checks; each gate is code.
 * The `implement` recipe is the single `implement-plan` edit it always was. Every call is
 * recorded on the planned issue under `build-implement`.
 */
export async function implementIn(
  path: string,
  context: ImplementContext,
  run: EditRun,
  { doable: { recipe }, settings }: Classified,
): Promise<ImplementEdit> {
  const head = (await git(path, ['rev-parse', 'HEAD'])).trim();
  const work = { repo: run.repo, work: implementWork };
  const test = run.ctx.config.repo?.revise?.test;
  const { issue } = context.planned;
  const scope = {
    repo: run.repo,
    subject: { kind: 'issue' as const, number: issue.number },
    version: attemptVersion(issue, head),
    stage: implementWork,
    rules: intentRules(run.ctx.config),
  };
  const spend = workSpend(run.ctx, work, settings.budget);
  const record = run.ctx.events.record;
  const attempts = editAttempts({
    path,
    base: head,
    settings,
    scope,
    record,
    work: spend,
    isTest: run.isTest,
  });
  const budget = (kind: 'implement-plan' | 'reproduce-bug') =>
    withinWork(taskBudget(run.ctx, kind, work), spend.left());
  const agent = (kind: string) => run.agent(settings.agents[kind]);
  const revision = { repository: run.repo, head };
  const { cwd } = attempts;
  const binding = { agent, cwd, revision, budget, test, isTest: run.isTest, scope, settings };
  const outcome = await runRecipe(recipe, {
    agents: bindSteps(recipe, context, binding),
    probes: worktreeProbes(path, { base: head, test, isTest: run.isTest }),
    record,
    attempt: attempts.attempt,
  });
  return editOf(outcome);
}

/** Pure: the edit a passing recipe's last agent step made, or what stopped a failing one. */
export function editOf(outcome: RecipeOutcome): ImplementEdit {
  const stopped = outcome.status === 'failed' ? outcome.steps.at(-1) : undefined;
  if (stopped && !stopped.output)
    return {
      rounds: [],
      status: 'rejected',
      refused: false,
      detail: `${outcome.recipe} stopped at ${stopped.step}: ${stopped.detail ?? 'failed'}`,
    };
  const last = stopped ?? outcome.steps.findLast((step) => step.output !== undefined);
  if (!last?.output) throw new Error(`the recipe ${outcome.recipe} ran no agent step`);
  return last.output as ImplementEdit;
}
