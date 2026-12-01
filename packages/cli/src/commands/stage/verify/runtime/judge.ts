import {
  runTask,
  stopReason,
  type Agent,
  type ProcessOutput,
  type TaskOutcome,
} from '@tolva/agents';
import { judgedResult, renderReport, unjudgedResult, type CaseResult } from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { taskAgent, type AgentsFor } from '../../../../runtime/agents.ts';
import { intentRules } from '../../../../runtime/config/intents.ts';
import { dailyBudgetLimit, taskBudget } from '../../../../runtime/limits/budget.ts';
import { withinWork } from '../../../../runtime/limits/work.ts';
import { withWorkType, type RecipeSettings } from '../../../../runtime/recipes/settings.ts';
import { judgmentEvents, type JudgmentVerdict } from '../../../../runtime/stage/judgment-events.ts';
import { callAllowance, judgeCallCap, type CallAllowance } from './judge-cap.ts';
import { judgmentKey, priorJudgment } from './judge-reuse.ts';
import { judgeTask, type JudgeScope } from './judge-task.ts';
import type { CaseJudge } from './run.ts';

/** The pull request whose cases are judged; each call is recorded on its head. */
export interface JudgeWhere {
  repo: string;
  pull: number;
  head: string;
}

export const judgeWork = 'verify';

/**
 * Judges case output with the owner's agent, picked on the first case that needs it, one
 * `judge-case` call per case, up to the run's cap. Input the pull request already had judged, byte
 * for byte, reuses that verdict without a call. Under `--ci` no agent runs, so such cases are not
 * judged. The pull request's work type settings pick the `judge-case` agent, add their guidance,
 * and cap each call's cost by the work's budget.
 */
export function caseJudge(
  ctx: CommandContext,
  where: JudgeWhere,
  agentsFor: AgentsFor,
  settings?: RecipeSettings,
): CaseJudge {
  if (ctx.values.ci === true)
    return () => Promise.resolve(unjudgedResult("agents judge on the owner's machine, not in CI"));
  const agent = once(() => pickedAgent(ctx, agentsFor, settings));
  const allowance = callAllowance(judgeCallCap(ctx.config));
  return async (claimCase, output) => {
    const task = withWorkType(
      judgeTask(claimCase, output, scopeOf(ctx, where, settings)),
      settings,
    );
    const prior = priorJudgment(ctx.events.query, where, judgmentKey(task));
    if (prior) return judgedResult(prior.result, output, prior.agent);
    const picked = callable(ctx, where, agent(), allowance);
    if (typeof picked === 'string') return unjudgedResult(picked);
    return judgeWith(ctx, picked, where, task, output);
  };
}

function scopeOf(ctx: CommandContext, where: JudgeWhere, settings?: RecipeSettings): JudgeScope {
  const called = taskBudget(ctx, 'judge-case', { repo: where.repo, work: judgeWork });
  const budget = withinWork(called, settings?.budget ?? {});
  return { repository: where.repo, head: where.head, budget };
}

/** The agent to call, or why no call is made: no agent, the day's budget, or the run's cap. */
function callable(
  ctx: CommandContext,
  where: JudgeWhere,
  picked: Agent | string,
  allowance: CallAllowance,
): Agent | string {
  if (typeof picked === 'string') return picked;
  return dailyBudgetLimit(ctx, { repo: where.repo, work: judgeWork }) ?? allowance() ?? picked;
}

async function judgeWith(
  ctx: CommandContext,
  agent: Agent,
  where: JudgeWhere,
  task: JudgeCaseTask,
  output: ProcessOutput,
): Promise<CaseResult> {
  const outcome = await runTask(agent, task, { cwd: ctx.cwd });
  const result = resultOf(outcome, output, agent.name);
  const scope = { repo: where.repo, number: where.pull, subject: 'pull' as const };
  const events = { ...scope, version: where.head, stage: judgeWork };
  judgmentEvents(events, outcome, verdictOf(outcome, result), intentRules(ctx.config)).forEach(
    ctx.events.record,
  );
  return result;
}

function resultOf(outcome: Judged, output: ProcessOutput, name: string): CaseResult {
  if (!outcome.ok) return unjudgedResult(`${name} failed: ${outcome.reason}`);
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return unjudgedResult(`${name} ${report.status}: ${stopReason(renderReport(report))}`);
  return judgedResult(report.result, output, name);
}

type Judged = TaskOutcome<'judge-case'>;
type JudgeCaseTask = ReturnType<typeof judgeTask>;

function verdictOf(outcome: Judged, result: CaseResult): JudgmentVerdict {
  if (!outcome.ok) return { ok: false, outcome: 'failed', reason: outcome.reason };
  if (result.status !== 'error') return { ok: true };
  return { ok: false, outcome: 'skipped', reason: result.reason ?? 'not judged' };
}

function pickedAgent(
  ctx: CommandContext,
  agentsFor: AgentsFor,
  settings?: RecipeSettings,
): Agent | string {
  try {
    return taskAgent(agentsFor(ctx), settings?.agents['judge-case']);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function once<T>(make: () => T): () => T {
  const cache: { value?: T; made?: true } = {};
  return () => {
    if (!cache.made) Object.assign(cache, { value: make(), made: true });
    return cache.value as T;
  };
}
