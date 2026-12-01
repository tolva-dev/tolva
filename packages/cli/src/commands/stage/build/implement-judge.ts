import { runTask, type TaskOutcome } from '@tolva/agents';
import { renderReport, revisionOf, type RunEvent, type WorkType } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { intentRules } from '../../../runtime/config/intents.ts';
import { taskBudget } from '../../../runtime/limits/budget.ts';
import type { JudgedType } from '../../../runtime/recipes/classify.ts';
import { classifyTask } from '../../../runtime/recipes/classify-task.ts';
import { judgmentEvents, type JudgmentVerdict } from '../../../runtime/stage/judgment-events.ts';
import type { ImplementRun } from './implement-run.ts';
import { plannedText } from './planned-issue.ts';

/** The stage `classify-work` calls on planned issues are recorded and budgeted under. */
export const classifyStage = 'build-classify';

/** Pure: what a classification is bound to: the planned issue's text. */
export function textVersion(issue: Issue): string {
  return revisionOf(issue.body).slice(0, 12);
}

/**
 * The work type a `classify-work` call picks for a planned issue among the candidates; one judged
 * before on the same text is reused rather than asked again.
 */
export async function judgeType(
  issue: Issue,
  candidates: readonly WorkType[],
  run: ImplementRun,
): Promise<JudgedType | undefined> {
  const before = judgedBefore(run, issue);
  if (before) return before;
  const head = await run.head();
  const budget = taskBudget(run.ctx, 'classify-work', { repo: run.repo, work: classifyStage });
  const work = { number: issue.number, title: issue.title, body: plannedText(issue) };
  const task = classifyTask(work, candidates, { repository: run.repo, head }, budget);
  const outcome = await runTask(run.agent(), task, { cwd: run.ctx.cwd });
  const where = { repo: run.repo, number: issue.number, version: head, stage: classifyStage };
  const verdict = verdictOf(outcome);
  judgmentEvents(where, outcome, verdict, intentRules(run.ctx.config)).forEach(
    run.ctx.events.record,
  );
  return verdict.ok && outcome.ok ? renderReport(outcome.report).result : undefined;
}

/** Pure: whether the call gave a usable type: a `done` report. */
export function verdictOf(outcome: TaskOutcome<'classify-work'>): JudgmentVerdict {
  if (!outcome.ok) return { ok: false, outcome: 'failed', reason: outcome.reason };
  const { status } = outcome.report;
  return status === 'done' ? { ok: true } : { ok: false, outcome: 'skipped', reason: status };
}

function judgedBefore(run: ImplementRun, issue: Issue): JudgedType | undefined {
  const query = {
    repo: run.repo,
    kind: 'work/classified' as const,
    subject: `issue/${issue.number}`,
    limit: 20,
  };
  const version = textVersion(issue);
  const event = run.ctx.events
    .query(query)
    .find(
      (each): each is Extract<RunEvent, { kind: 'work/classified' }> =>
        each.kind === 'work/classified' &&
        each.version === version &&
        each.payload.source === 'judgment',
    );
  return event && { workType: event.payload.workType, reason: event.payload.reason };
}
