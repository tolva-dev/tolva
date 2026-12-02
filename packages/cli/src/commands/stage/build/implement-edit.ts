import type { Agent } from '@tolva/agents';
import type { AgentChoice } from '../../../runtime/agents.ts';
import type { IsTestFile } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { git } from '../../../runtime/git/git.ts';
import { taskBudget } from '../../../runtime/limits/budget.ts';
import { withinWork, workSpend } from '../../../runtime/limits/work.ts';
import { editAttempts } from '../../../runtime/recipes/attempts/edit-run.ts';
import { worktreeProbes } from '../../../runtime/recipes/probes.ts';
import { collectAttempts } from '../../../runtime/recipes/evidence/collect.ts';
import type { SignalProbe } from '../../../runtime/recipes/attempts/signals.ts';
import { runRecipe } from '../../../runtime/recipes/run.ts';
import { attemptVersion, implementWork } from './implement-attempts.ts';
import { bindSteps } from './implement-bindings.ts';
import type { Classified } from './implement-classify.ts';
import type { ImplementContext } from './implement-context.ts';
import { implementResult, type ImplementResult } from './implement-outcome.ts';

export type { ImplementEdit, ImplementResult } from './implement-outcome.ts';

export interface EditRun {
  ctx: CommandContext;
  repo: string;
  /** The agent a task kind's recipe choice names, else the picked one. */
  agent(choice?: AgentChoice): Agent;
  isTest: IsTestFile;
  /** The repository's signal measurement, which best-of-N ranks attempts by. */
  signals?: SignalProbe | undefined;
}

/**
 * Runs the recipe of the planned issue's work type in the worktree at `path`: each agent step is
 * its kind's task with the work type's guidance, run by the agent the work type's settings name
 * for that kind, and decided by its checks; each gate is code.
 * The `implement` recipe is the single `implement-plan` edit it always was. Every call is
 * recorded on the planned issue under `build-implement`; the result carries the recipe's evidence.
 */
export async function implementIn(
  path: string,
  context: ImplementContext,
  run: EditRun,
  { doable: { recipe }, settings, classification }: Classified,
): Promise<ImplementResult> {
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
  const collected = collectAttempts(run.ctx.events.record);
  const { record } = collected;
  const attempts = editAttempts({
    path,
    base: head,
    settings,
    scope,
    record,
    work: spend,
    isTest: run.isTest,
    signals: run.signals,
    checkout: run.ctx.cwd,
  });
  const budget = (kind: 'implement-plan' | 'reproduce-bug') =>
    withinWork(taskBudget(run.ctx, kind, work), spend.left());
  const agent = (kind: string) => run.agent(settings.agents[kind]);
  const revision = { repository: run.repo, head };
  const { cwd } = attempts;
  const binding = { agent, cwd, revision, budget, test, isTest: run.isTest, scope, settings };
  const outcome = await runRecipe(recipe, {
    agents: bindSteps(recipe, context, binding),
    probes: worktreeProbes(path, { base: head, test, isTest: run.isTest, checkout: run.ctx.cwd }),
    record,
    attempt: attempts.attempt,
  });
  const { workType } = classification;
  const meta = { stage: implementWork, workType, test, calls: `issue/${issue.number}` };
  return implementResult(outcome, collected.attempts(), meta);
}
