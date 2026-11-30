import type { AgentCall } from '../agents/task-record.ts';
import type { EventDraft } from './run-event.ts';
import type { Subject } from './subjects.ts';

/** Where agent calls are recorded: the subject, the version they ran on, and the stage. */
export interface AgentScope {
  repo: string;
  subject: Subject;
  version: string | null;
  stage: string;
}

/** One `agent/task` per call, linked to its `agent/report` by the task id. */
export function agentTaskEvents(scope: AgentScope, calls: readonly AgentCall[]): EventDraft[] {
  const { repo, subject, version, stage } = scope;
  return calls.map((call) => ({
    repo,
    subject,
    version,
    kind: 'agent/task',
    payload: { stage, ...call },
  }));
}

/** The task ids an `agent/report` links to. */
export function taskIds(calls: readonly AgentCall[]): string[] {
  return calls.map((call) => call.task.id);
}
