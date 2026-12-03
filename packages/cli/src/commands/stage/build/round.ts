import { runTask, type Agent } from '@tolva/agents';
import { continues, readDiscussion, writeEffect, type Effect, type EventDraft } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { intentRules } from '../../../runtime/config/intents.ts';
import { dailyBudgetLimit, taskBudget } from '../../../runtime/limits/budget.ts';
import { judgmentEvents } from '../../../runtime/stage/judgment-events.ts';
import { throwFailure, type Writer } from '../../../runtime/writer/writer.ts';
import type { RoundContext } from './context.ts';
import { decisionsIn, decisionsSoFar } from './summary.ts';
import { roundTask } from './task.ts';
import { roundVerdict } from './verdict.ts';
import { roundWrites } from './writes.ts';

export const buildWork = 'build';

/** What every round of a run shares. */
export interface RoundRun {
  ctx: CommandContext;
  agent(): Agent;
  writer: Writer;
  repo: string;
  /** The default branch commit, fetched once the first round needs it. */
  head(): Promise<string>;
}

export interface RoundTaken {
  outcome: 'round' | 'skipped' | 'failed' | 'deferred';
  round?: number;
  questions?: number;
  spec?: string;
  reason?: string;
  effects: Effect[];
}

/**
 * One round on one idea: a `build-round` call under the day's budget, its events, then the
 * running summary and the round comment. `decided` are the `spec` answers' events, recorded only
 * once the round reads them.
 */
export async function takeRound(
  context: RoundContext,
  run: RoundRun,
  decided: readonly EventDraft[],
): Promise<RoundTaken> {
  const { ctx, repo } = run;
  const scope = { repo, work: buildWork };
  const limited = dailyBudgetLimit(ctx, scope);
  if (limited) return { outcome: 'deferred', reason: limited, effects: [] };
  const head = await run.head();
  const round = (readDiscussion(context.idea.body).mark?.round ?? 0) + 1;
  const budget = taskBudget(ctx, 'build-round', scope);
  const task = roundTask(context, { repository: repo, head, budget, round });
  const outcome = await runTask(run.agent(), task, { cwd: ctx.cwd });
  const verdict = roundVerdict(outcome);
  const where = { repo, number: context.idea.number, version: head, stage: buildWork };
  [...decided, ...judgmentEvents(where, outcome, verdict, intentRules(ctx.config))].forEach(
    ctx.events.record,
  );
  if (!verdict.ok) return { outcome: verdict.outcome, reason: verdict.reason, effects: [] };
  const { result, spec } = verdict;
  const decisions = decisionsSoFar(decisionsIn(context.summary), result.decisionsRecorded);
  const records = await run.writer.write(
    roundWrites(context.idea, { round, decisions, result, spec }),
  );
  throwFailure(records);
  const effects = records.map(writeEffect);
  const stopped = records.find((record) => !continues(record.outcome));
  if (stopped) return { outcome: 'deferred', reason: stoppedReason(stopped), effects };
  const taken = { round, questions: result.questions.length, ...(spec && { spec }) };
  return { outcome: 'round', ...taken, effects };
}

/** Why a write did not go through, for the result. */
export function stoppedReason({ outcome, reason }: { outcome: string; reason?: string }): string {
  return reason ? `${outcome}: ${reason}` : outcome;
}
