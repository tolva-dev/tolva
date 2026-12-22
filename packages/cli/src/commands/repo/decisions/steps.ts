import { repositorySubject, topicOf, type Topic, type Write } from '@tolva/core';
import type { Ask } from './asks.ts';
import { decisionDraft, withdrawnComment } from './body.ts';
import type { DecisionInputs, Tracked } from './plan.ts';
import { resolveOpen } from './resolve.ts';
import { resolutionWrites, tolva, versionOf } from './writes.ts';

type DecisionOutcome =
  'created' | 'updated' | 'unchanged' | 'deferred' | 'settled' | 'closed' | 'held';

export interface DecisionResult {
  /** The decision id, also the issue's fingerprint. */
  id: string;
  /** Absent for an open issue whose decision is no longer asked. */
  topic?: string;
  outcome: DecisionOutcome;
  number?: number;
  /** The option tolva applied, and who chose it; absent `by` means the default. */
  applied?: { verb: string; by?: string };
}

export interface DecisionStep extends DecisionResult {
  /** One batch for the writer: it stops at the first write that is not applied. */
  writes: Write[];
}

/** `resolved` value for an issue tolva closed because its decision is no longer asked. */
export const withdrawn = 'withdrawn';

/** The id and topic of a step, before its outcome. */
export function summaryOf(id: string, { decision }: Ask) {
  return { id, topic: decision.topic, writes: [] };
}

/** Opens the issue asking a new decision. */
export function createStep(id: string, ask: Ask, inputs: DecisionInputs): DecisionStep {
  const mark = {
    ...versionOf(ask),
    since: inputs.now,
    asked: inputs.now,
    topic: ask.decision.topic,
  };
  const { title, body, labels } = decisionDraft(id, ask, topicFor(ask, inputs), mark);
  const payload = { fingerprint: id, title, body, labels, decision: mark, role: 'decision' };
  const create = {
    kind: 'issue-create' as const,
    subject: repositorySubject,
    payload,
    expected: {},
  };
  return { ...summaryOf(id, ask), outcome: 'created', writes: [{ ...create, ...tolva }] };
}

/** What becomes of an open decision issue: left, withdrawn, refreshed, or resolved. */
export function openStep(tracked: Tracked, ask: Ask | undefined, inputs: DecisionInputs) {
  const { issue, id, mark } = tracked;
  const base = { id, number: issue.number };
  if (mark.resolved) return { ...base, outcome: 'unchanged', writes: [] } satisfies DecisionStep;
  if (!ask) return withdrawStep(tracked);
  return resolveOpen(tracked, ask, topicFor(ask, inputs), inputs);
}

function withdrawStep(tracked: Tracked): DecisionStep {
  const { id, issue } = tracked;
  const writes = resolutionWrites(tracked, withdrawn, withdrawnComment);
  return { id, number: issue.number, outcome: 'closed', writes };
}

function topicFor({ decision }: Ask, { topics }: DecisionInputs): Topic {
  const topic = topicOf(decision.topic, topics);
  if (!topic) throw new Error(`Unknown decision topic: ${decision.topic}`);
  return topic;
}
