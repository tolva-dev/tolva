import {
  renderTitle,
  repositorySubject,
  revisionOf,
  topicOf,
  type DecisionMark,
  type Topic,
  type Write,
  type WriteExpected,
  type WriteKind,
  type WriteOf,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { issueBody } from '../../../runtime/issues/issues.ts';
import type { Ask } from './asks.ts';
import { decisionDraft, withdrawnComment } from './body.ts';
import type { DecisionInputs, Tracked } from './plan.ts';
import { resolveOpen } from './resolve.ts';

export type DecisionOutcome =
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

/** The issue's title and body for the ask under this mark, or none when they are current. */
export function refreshWrites(tracked: Tracked, ask: Ask, topic: Topic, mark: DecisionMark) {
  const { issue, id } = tracked;
  const draft = decisionDraft(id, ask, topic, mark);
  if (renderTitle(draft.title) === issue.title && issueBody(draft) === issue.body) return [];
  const { title, body } = draft;
  const payload = { fingerprint: id, title, body, labels: [], decision: mark };
  return [issueWrite('issue-update', issue, payload, { revision: revisionOf(issue.body) })];
}

/** Records `resolved` in the body's mark, comments, performs the effect, and closes or holds. */
export function resolutionWrites(
  tracked: Tracked,
  resolved: string,
  comment: string,
  { hold, effects = [] }: { hold?: string | undefined; effects?: readonly Write[] } = {},
) {
  const { issue, mark, id: fingerprint } = tracked;
  const revision = { revision: revisionOf(issue.body) };
  const decision = { ...mark, resolved };
  return [
    issueWrite('issue-update', issue, { fingerprint, labels: [], decision }, revision),
    issueWrite('comment', issue, { body: comment }, {}),
    ...effects,
    hold
      ? issueWrite('label', issue, { add: [hold], remove: [] }, { labels: issue.labels })
      : issueWrite('issue-close', issue, { fingerprint }, revision),
  ];
}

const tolva = { as: 'tolva', source: { command: 'repo:decisions' } } as const;

function issueWrite<K extends WriteKind>(
  kind: K,
  issue: Issue,
  payload: WriteOf<K>['payload'],
  expected: WriteExpected,
): WriteOf<K> {
  const subject = { kind: 'issue' as const, number: issue.number };
  return { kind, subject, payload, expected, ...tolva } as WriteOf<K>;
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

/** The ask's version as an optional field. */
export function versionOf({ decision }: Ask): { version?: string } {
  return decision.version === undefined ? {} : { version: decision.version };
}
