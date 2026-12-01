import type { AgentReport, AgentTask } from '@tolva/agents';
import {
  agentReport,
  taskRecord,
  type AgentTaskRecord,
  type EventReader,
  type RunEvent,
} from '@tolva/core';

/** A verdict recorded earlier on the pull request for the same input, and who gave it. */
export interface PriorJudgment {
  result: AgentReport<'judge-case'>['result'];
  agent: string;
}

/** The pull request whose earlier `judge-case` calls may be reused. */
export interface ReuseWhere {
  repo: string;
  pull: number;
}

/** Enough rows for every judgment one pull request records. */
export const priorRows = 1_000;

/** What the agent reads, as digests: equal keys mean byte-identical instructions and attachments. */
export function judgmentKey(task: AgentTask): string {
  return keyOf(taskRecord(task));
}

/**
 * The verdict of an earlier `judge-case` call on the pull request whose input had `key`, as its
 * `agent/task` and `agent/report` in the run log recorded them; undefined when none was usable.
 */
export function priorJudgment(
  read: EventReader,
  where: ReuseWhere,
  key: string,
): PriorJudgment | undefined {
  const query = { repo: where.repo, subject: `pull/${where.pull}`, limit: priorRows };
  const ids = new Set(read({ ...query, kind: 'agent/task' }).flatMap((e) => taskIdOf(e, key)));
  if (ids.size === 0) return undefined;
  return read({ ...query, kind: 'agent/report' }).flatMap((e) => judgmentsOf(e, ids))[0];
}

function keyOf(record: AgentTaskRecord): string {
  const texts = [{ name: 'instructions', ...record.instructions }, ...record.attachments];
  return texts.map(({ name, digest, size }) => `${name}:${digest}:${size}`).join(' ');
}

function taskIdOf(event: RunEvent, key: string): string[] {
  if (event.kind !== 'agent/task' || event.payload.task.kind !== 'judge-case') return [];
  return keyOf(event.payload.task) === key ? [event.payload.task.id] : [];
}

function judgmentsOf(event: RunEvent, ids: ReadonlySet<string>): PriorJudgment[] {
  if (event.kind !== 'agent/report' || event.payload.outcome !== 'ran') return [];
  if (!(event.payload.tasks ?? []).some((id) => ids.has(id))) return [];
  return (event.payload.reports ?? []).flatMap((report) => {
    const parsed = agentReport('judge-case').safeParse(report);
    return parsed.success ? [{ result: parsed.data.result, agent: parsed.data.run.agent }] : [];
  });
}
