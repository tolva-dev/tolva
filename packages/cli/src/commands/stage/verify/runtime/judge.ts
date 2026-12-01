import {
  runTask,
  stopReason,
  type Agent,
  type ProcessOutput,
  type TaskOutcome,
} from '@tolva/agents';
import { judgedResult, renderReport, unjudgedResult, type CaseResult } from '@tolva/core';
import type { CommandContext } from '../../../../runtime/cli/command.ts';
import { pickAgents, type AgentPicker } from '../../../../runtime/agents.ts';
import { intentRules } from '../../../../runtime/config/intents.ts';
import { dailyBudgetLimit, taskBudget } from '../../../../runtime/limits/budget.ts';
import { judgmentEvents, type JudgmentVerdict } from '../../../../runtime/stage/judgment-events.ts';
import { judgeTask } from './judge-task.ts';
import type { CaseJudge, JudgedCase } from './run.ts';

/** The pull request whose cases are judged; each call is recorded on its head. */
export interface JudgeWhere {
  repo: string;
  pull: number;
  head: string;
}

export const judgeWork = 'verify';

/**
 * Judges case output with the owner's agent, picked on the first case that needs it, one
 * `judge-case` call per case. Under `--ci` no agent runs, so such cases are not judged.
 */
export function caseJudge(
  ctx: CommandContext,
  where: JudgeWhere,
  agentsFor: AgentPicker = pickAgents,
): CaseJudge {
  if (ctx.values.ci === true)
    return () => Promise.resolve(unjudgedResult("agents judge on the owner's machine, not in CI"));
  const agent = once(() => pickedAgent(ctx, agentsFor));
  return async (claimCase, output) => {
    const picked = agent();
    if (typeof picked === 'string') return unjudgedResult(picked);
    const limited = dailyBudgetLimit(ctx, { repo: where.repo, work: judgeWork });
    return limited ? unjudgedResult(limited) : judgeWith(ctx, picked, where, claimCase, output);
  };
}

async function judgeWith(
  ctx: CommandContext,
  agent: Agent,
  where: JudgeWhere,
  claimCase: JudgedCase,
  output: ProcessOutput,
): Promise<CaseResult> {
  const budget = taskBudget(ctx, 'judge-case', { repo: where.repo, work: judgeWork });
  const task = judgeTask(claimCase, output, { repository: where.repo, head: where.head, budget });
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

function verdictOf(outcome: Judged, result: CaseResult): JudgmentVerdict {
  if (!outcome.ok) return { ok: false, outcome: 'failed', reason: outcome.reason };
  if (result.status !== 'error') return { ok: true };
  return { ok: false, outcome: 'skipped', reason: result.reason ?? 'not judged' };
}

function pickedAgent(ctx: CommandContext, agentsFor: AgentPicker): Agent | string {
  try {
    return agentsFor(ctx).reviewer;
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
