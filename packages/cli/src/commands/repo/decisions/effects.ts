import {
  fingerprint,
  repositorySubject,
  type Answer,
  type Asker,
  type DecisionResolution,
  type DecisionWrite,
  type Write,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';
import type { Ask } from './asks.ts';
import type { Tracked } from './plan.ts';

/** What applying the option is: built-in topics record it; an asker's effect may ask for writes. */
export function effectWrites(tracked: Tracked, ask: Ask, chosen: Chosen): Write[] {
  const { asker } = ask;
  if (!asker?.apply) return [];
  const writes = asker.apply(resolutionOf(tracked, ask, chosen)) ?? [];
  return writes.map((write) => writeOf(write, tracked.issue, asker));
}

/** The option applied: a person's answer, or the default with no author. */
export type Chosen = Pick<Answer, 'verb'> & Partial<Pick<Answer, 'argument' | 'reason' | 'by'>>;

function resolutionOf({ issue, mark }: Tracked, { decision }: Ask, chosen: Chosen) {
  const { verb, argument, reason, by } = chosen;
  const optional = definedOf({ version: mark.version, argument, reason, by });
  const { topic, subject } = decision;
  const resolution: DecisionResolution = { topic, subject, verb, ...optional, issue: issue.number };
  return resolution;
}

type Defined<T> = { [K in keyof T]?: Exclude<T[K], undefined> };

function definedOf<T extends Record<string, string | undefined>>(fields: T): Defined<T> {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);
  return Object.fromEntries(entries) as Defined<T>;
}

function writeOf(write: DecisionWrite, issue: Issue, asker: Asker): Write {
  const base = { as: 'tolva', source: { command: 'repo:decisions', action: asker.id } } as const;
  const subject = { kind: 'issue' as const, number: issue.number };
  if (write.kind === 'comment')
    return { ...base, kind: 'comment', subject, payload: { body: write.body }, expected: {} };
  if (write.kind === 'label') {
    const payload = { add: [...write.add], remove: [...(write.remove ?? [])] };
    return { ...base, kind: 'label', subject, payload, expected: { labels: issue.labels } };
  }
  const { key, title, body, labels = [] } = write;
  const payload = { fingerprint: fingerprint(asker.id, key), title, body, labels: [...labels] };
  return { ...base, kind: 'issue-create', subject: repositorySubject, payload, expected: {} };
}
