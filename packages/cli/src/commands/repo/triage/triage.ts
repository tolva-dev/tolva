import { runTask, type Agent } from '@tolva/agents';
import { writeEffect, type Effect } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { dailyBudgetLimit, taskBudget } from '../../../runtime/limits/budget.ts';
import { judgmentEvents } from '../../../runtime/stage/judgment-events.ts';
import { throwFailure, type Writer } from '../../../runtime/writer/writer.ts';
import type { TriageContext } from './context.ts';
import { triageTask } from './task.ts';
import { triageVerdict, type TriageResult } from './verdict.ts';
import { triageWrites } from './writes.ts';

export interface IdeaTriage {
  number: number;
  outcome: 'triaged' | 'skipped' | 'failed' | 'deferred';
  classification?: TriageResult['classification'];
  duplicateOf?: number;
  reason?: string;
}

export interface TriageRun {
  ctx: CommandContext;
  agent: Agent;
  writer: Writer;
  context: TriageContext;
  repo: string;
  head: string;
}

export const triageWork = 'triage';

/** One idea: a `triage-idea` call under the day's budget, then its comment and label. */
export async function triageOne(
  idea: Issue,
  run: TriageRun,
): Promise<{ triage: IdeaTriage; effects: Effect[] }> {
  const { ctx, repo, head } = run;
  const number = idea.number;
  const limited = dailyBudgetLimit(ctx, { repo, work: triageWork });
  if (limited) return { triage: { number, outcome: 'deferred', reason: limited }, effects: [] };
  const budget = taskBudget(ctx, 'triage-idea', { repo, work: triageWork });
  const task = triageTask(idea, run.context, { repository: repo, head, budget });
  const outcome = await runTask(run.agent, task, { cwd: ctx.cwd });
  const verdict = triageVerdict(outcome, number, ideaNumbers(run.context));
  const rules = intentRules(ctx.config);
  const where = { repo, number, version: head, stage: 'triage' };
  judgmentEvents(where, outcome, verdict, rules).forEach(ctx.events.record);
  if (!verdict.ok)
    return { triage: { number, outcome: verdict.outcome, reason: verdict.reason }, effects: [] };
  const records = await run.writer.write(triageWrites(idea, verdict.result));
  throwFailure(records);
  return { triage: triaged(number, verdict.result), effects: records.map(writeEffect) };
}

function triaged(number: number, result: TriageResult): IdeaTriage {
  const { classification, duplicateOf } = result;
  return { number, outcome: 'triaged', classification, ...(duplicateOf && { duplicateOf }) };
}

function ideaNumbers(context: TriageContext): Set<number> {
  return new Set(context.ideas.map((idea) => idea.number));
}
