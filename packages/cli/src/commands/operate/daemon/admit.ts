import { workSubjectText, type EventDraft, type Subject, type WorkItem } from '@tolva/core';
import { admission, type AdmissionSources, type RepoAdmission } from './admission.ts';

/** Admits an item or says why not; the daemon keeps one across passes. */
export type Admit = (item: WorkItem, repo: RepoAdmission) => string | undefined;

export interface AdmitOutputs {
  record(draft: EventDraft): void;
  log(event: Record<string, unknown>): void;
}

/**
 * Admission with its recording: a `limited` item is logged and recorded as `work/limited` when its
 * reason changes, not on every pass, and forgotten once it is admitted again.
 */
export function createAdmit(sources: AdmissionSources, outputs: AdmitOutputs): Admit {
  const last = new Map<string, string>();
  return (item, repo) => {
    const key = `${item.kind} ${workSubjectText(item.repo, item.subject)}`;
    const reason = admission(item, repo, sources);
    if (reason === undefined) last.delete(key);
    else if (last.get(key) !== reason) {
      last.set(key, reason);
      report(item, reason, outputs);
    }
    return reason;
  };
}

function report(item: WorkItem, reason: string, { record, log }: AdmitOutputs) {
  const subject = eventSubject(item.subject);
  log({ event: 'limited', repo: item.repo, kind: item.kind, subject, reason });
  record({
    repo: item.repo,
    subject,
    version: item.version === '' ? null : item.version,
    kind: 'work/limited',
    payload: { kind: item.kind, reason },
  });
}

function eventSubject(subject: WorkItem['subject']): Subject {
  return subject.kind === 'pull' || subject.kind === 'issue'
    ? { kind: subject.kind, number: subject.number }
    : { kind: subject.kind };
}
