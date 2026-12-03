import type { EventDraft, Subject, WorkItem } from '@tolva/core';
import type { Running } from './running.ts';

export interface StuckOutputs {
  record(draft: EventDraft): void;
  log(event: Record<string, unknown>): void;
}

/**
 * Reports an item still running past its deadline as a `stuck` line and a `work/stuck` event. The
 * queue no longer waits for it; the next sweep removes the worktree it left in the clone.
 */
export function reportStuck({ record, log }: StuckOutputs) {
  return ({ item, startedAt, deadlineAt }: Running) => {
    const subject = eventSubject(item.subject);
    const times = {
      startedAt: new Date(startedAt).toISOString(),
      deadlineAt: new Date(deadlineAt).toISOString(),
    };
    log({ event: 'stuck', repo: item.repo, kind: item.kind, subject, ...times });
    record({
      repo: item.repo,
      subject,
      version: item.version === '' ? null : item.version,
      kind: 'work/stuck',
      payload: { kind: item.kind, ...times },
    });
  };
}

export function eventSubject(subject: WorkItem['subject']): Subject {
  return subject.kind === 'pull' || subject.kind === 'issue'
    ? { kind: subject.kind, number: subject.number }
    : { kind: subject.kind };
}
