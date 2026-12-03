import { plannedLabel } from '@tolva/core';
import { repositoryPulls } from '@tolva/forge';
import { dailyBudgetLimit } from '../../../runtime/limits/budget.ts';
import { earlierAttempt, implementWork } from './implement-attempts.ts';
import { defaultBuildWip, openImplementations, readyIssues } from './implement-due.ts';
import {
  idsOf,
  type Implementation,
  type ImplementRound,
  type ImplementRun,
} from './implement-run.ts';
import { implementIssue } from './implement-step.ts';
import type { PlannedIssue } from './planned-issue.ts';

/**
 * Takes up the planned issues ready to implement (only an idea's when one is named), oldest first,
 * while Build's WIP has room: the first one that was not tried at this version and fits the day's
 * budgets is implemented; the rest wait for a later run.
 */
export async function buildImplementations(
  run: ImplementRun,
  only?: number,
): Promise<Implementation[]> {
  const [labeled, { open, closed }] = await Promise.all([
    run.forge.labeledIssues(plannedLabel),
    repositoryPulls(run.forge),
  ]);
  const ready = readyIssues(labeled, { open, closed }, only);
  const wip = run.ctx.config.repo?.build?.wip ?? defaultBuildWip;
  const opened = openImplementations(open);
  if (opened >= wip && ready.length > 0) {
    const reason = `${opened} of ${wip} build implementation pull requests are open`;
    return ready.map((planned) => stopped(planned, 'waiting', reason));
  }
  return ready.reduce<Promise<Implementation[]>>(
    async (pending, planned) => [...(await pending), await takeUp(planned, await pending, run)],
    Promise.resolve([]),
  );
}

/** One implementation per run; issues tried at this version or over budget are passed over. */
async function takeUp(
  planned: PlannedIssue,
  done: readonly Implementation[],
  run: ImplementRun,
): Promise<Implementation> {
  if (done.some(({ round }) => !['skipped', 'deferred'].includes(round.outcome)))
    return stopped(planned, 'deferred', 'one implementation per run');
  const tried = earlierAttempt(run.ctx, run.repo, planned.issue, await run.head());
  if (tried) return stopped(planned, 'skipped', tried);
  const limited = dailyBudgetLimit(run.ctx, { repo: run.repo, work: implementWork });
  if (limited) return stopped(planned, 'deferred', limited);
  return implementIssue(planned, run);
}

function stopped(
  planned: PlannedIssue,
  outcome: ImplementRound['outcome'],
  reason: string,
): Implementation {
  return { round: { ...idsOf(planned), outcome, reason }, effects: [] };
}
