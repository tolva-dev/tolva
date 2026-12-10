import { quotaReason, workSubjectText, type EventDraft, type WorkItem } from '@tolva/core';
import { eventSubject } from './stuck.ts';
import { admission, type AdmissionSources, type RepoAdmission } from './admission.ts';
import { subscriptionUntil } from './subscription.ts';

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
      report(item, reason, untilOf(item, reason, repo, sources), outputs);
    }
    return reason;
  };
}

function report(
  item: WorkItem,
  reason: string,
  until: string | undefined,
  { record, log }: AdmitOutputs,
) {
  const subject = eventSubject(item.subject);
  const when = until === undefined ? {} : { until };
  log({ event: 'limited', repo: item.repo, kind: item.kind, subject, reason, ...when });
  record({
    repo: item.repo,
    subject,
    version: item.version === '' ? null : item.version,
    kind: 'work/limited',
    payload: { kind: item.kind, reason, ...when },
  });
}

/** When a quota or subscription limit lifts: the reset of the quota or window that set it. */
function untilOf(
  item: WorkItem,
  reason: string,
  repo: RepoAdmission,
  sources: AdmissionSources,
): string | undefined {
  if (reason === quotaReason) return repo.quota?.resetAt;
  return subscriptionUntil(item, reason, sources);
}
