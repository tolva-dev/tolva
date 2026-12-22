import {
  needsObservation,
  revisionOf,
  subjectText,
  withLabelChange,
  writeStaleness,
  type Subject,
  type Write,
  type WriteAs,
  type WriteObserved,
} from '@tolva/core';
import type { ForgeView } from '@tolva/forge';

export interface Observation {
  facts: WriteObserved;
  /** The expected fact that no longer holds. */
  stale?: string;
}

/** Re-reads a write's subject just before it is performed, at most once per subject. */
export interface Observe {
  (write: Write): Promise<Observation | undefined>;
  /** Carries an applied label write into what later writes of the batch observe. */
  follow(write: Write): void;
}

export function observer(forges: Partial<Record<WriteAs, ForgeView>>): Observe {
  const seen = new Map<string, Promise<WriteObserved>>();
  const observe = async (write: Write) => {
    const forge = forges[write.as] ?? forges.tolva;
    if (!forge || !needsObservation(write)) return undefined;
    const key = subjectText(write.subject);
    const facts = seen.get(key) ?? readFacts(forge, write.subject);
    seen.set(key, facts);
    const stale = writeStaleness(write, await facts);
    return { facts: await facts, ...(stale && { stale }) };
  };
  return Object.assign(observe, { follow: (write: Write) => follow(seen, write) });
}

function follow(seen: Map<string, Promise<WriteObserved>>, write: Write): void {
  const key = subjectText(write.subject);
  const facts = seen.get(key);
  if (write.kind !== 'label' || !facts) return;
  const change = write.payload;
  const labelled = (labels: readonly string[] = []) => withLabelChange(labels, change);
  seen.set(
    key,
    facts.then((observed) => ({ ...observed, labels: labelled(observed.labels) })),
  );
}

async function readFacts(forge: ForgeView, subject: Subject): Promise<WriteObserved> {
  if (subject.number === undefined) return {};
  if (subject.kind === 'pull') {
    const pull = await forge.pullRequest(subject.number);
    const { headSha: head, baseSha: base, labels, body } = pull;
    return { head, base, labels, body, revision: revisionOf(body) };
  }
  const issue = await forge.issue(subject.number, subject.kind === 'issue' ? 'issue' : undefined);
  const { labels, body, title } = issue;
  return { labels, body, title, revision: revisionOf(body), open: issue.state === 'open' };
}
