import { randomUUID } from 'node:crypto';
import type { AgentTaskRecord } from '@tolva/core';
import type { AgentKind, AgentReport, AgentRun, AgentTask } from '@tolva/plugin';
import type { GuidedAgent } from './guidance.ts';
import { budgetLeft } from './budget-left.ts';
import { runTask, type TaskCall } from './task.ts';

/** What the checks after a round found; they decide, the report only steers. */
export type EditCheck<T> =
  | { ok: true; value: T; left?: string | undefined }
  | { ok: false; detail: string; left?: string | undefined; refused?: boolean };

export type EditChecks = 'passed' | 'failed' | 'refused' | 'not-run';

/** One reply of an edit call, with the outcome of the checks that followed it. */
export interface EditRound<K extends AgentKind> {
  /** The task this reply answered, as the run log keeps it. */
  task: AgentTaskRecord;
  report: AgentReport<K>;
  checks: EditChecks;
  detail?: string;
}

export type EditOutcome<K extends AgentKind, T> = { rounds: EditRound<K>[] } & (
  | { status: 'passed'; value: T }
  | { status: 'rejected'; detail: string; refused: boolean }
  | { status: 'blocked' | 'declined'; report: AgentReport<K> }
  | { status: 'failed'; detail: string; run: AgentRun; task: AgentTaskRecord }
);

export interface EditCall<K extends AgentKind, T> extends TaskCall {
  /** The checks run after every `done` or `partial` reply: tests, rule re-run, test weakening. */
  check: (report: AgentReport<K>) => Promise<EditCheck<T>>;
}

/**
 * Runs an edit task and acts on its status: `done` goes to the checks, which decide, and a failing
 * check makes it partial; `partial` asks again in the same session while rounds remain; `blocked`
 * and `declined` stop at once. A change that weakens tests is refused without asking again.
 */
export async function runEdit<K extends AgentKind, T>(
  agent: GuidedAgent,
  task: AgentTask & { kind: K },
  call: EditCall<K, T>,
): Promise<EditOutcome<K, T>> {
  return editRound({ agent, task, call }, task, []);
}

interface Edit<K extends AgentKind, T> {
  agent: GuidedAgent;
  task: AgentTask & { kind: K };
  call: EditCall<K, T>;
}

async function editRound<K extends AgentKind, T>(
  edit: Edit<K, T>,
  current: AgentTask & { kind: K },
  rounds: EditRound<K>[],
): Promise<EditOutcome<K, T>> {
  const outcome = await runTask(edit.agent, current, edit.call);
  const { task } = outcome;
  if (!outcome.ok)
    return { status: 'failed', detail: outcome.reason, run: outcome.run, task, rounds };
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined') {
    const stopped = { task, report, checks: 'not-run' as const };
    return { status: report.status, report, rounds: [...rounds, stopped] };
  }
  const checked = await edit.call.check(report);
  const done = [...rounds, { task, ...roundOf(report, checked) }];
  if (!checked.ok && checked.refused)
    return { status: 'rejected', detail: checked.detail, refused: true, rounds: done };
  if (checked.ok && report.status === 'done')
    return { status: 'passed', value: checked.value, rounds: done };
  const next = continuation(edit.task, done, checked.left);
  if (next) return editRound(edit, next, done);
  if (checked.ok) return { status: 'passed', value: checked.value, rounds: done };
  return { status: 'rejected', detail: checked.detail, refused: false, rounds: done };
}

function roundOf<K extends AgentKind>(report: AgentReport<K>, checked: EditCheck<unknown>) {
  return checked.ok
    ? { report, checks: 'passed' as const }
    : {
        report,
        checks: checked.refused ? ('refused' as const) : ('failed' as const),
        detail: checked.detail,
      };
}

/**
 * The same task, asked again in the session of the last reply with what the checks left as the
 * last attachment of the user prompt (the kind's instructions stay in the system prompt), under
 * what its budget has left; none once the rounds or the budget are spent.
 */
function continuation<K extends AgentKind>(
  task: AgentTask & { kind: K },
  rounds: EditRound<K>[],
  left: string | undefined,
): (AgentTask & { kind: K }) | undefined {
  const used = rounds.reduce((total, round) => total + round.report.run.rounds, 0);
  const session = rounds.at(-1)?.report.run.session;
  const budget = budgetLeft(
    task.budget,
    rounds.map((round) => round.report.run),
  );
  if (used >= task.rounds || !session || !budget) return undefined;
  const again = { name: 'Continue', text: againPrompt(left) };
  const context = { ...task.context, attachments: [...task.context.attachments, again] };
  return { ...task, id: randomUUID(), context, session, rounds: task.rounds - used, budget };
}

export function againPrompt(left: string | undefined): string {
  return [
    left
      ? `The checks after your change found this left to do:\n${left}`
      : 'You reported the task as partial.',
    'Continue in the same worktree within the same limits, then reply with a new report.',
  ].join('\n\n');
}
