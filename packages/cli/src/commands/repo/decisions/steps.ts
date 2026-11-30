import { decisionMarker, outboundText, topicOf, type DecisionMark, type Topic } from '@tolva/core';
import type { IssueInput } from '@tolva/forge';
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

/** Decision issues still call the forge directly; moving them to the writer is a follow-up. */
export type DecisionWrite =
  | { kind: 'create'; input: IssueInput }
  | { kind: 'update'; number: number; fields?: { title: string; body: string }; labels: string[] }
  | { kind: 'close'; number: number }
  | { kind: 'comment'; number: number; body: string }
  | { kind: 'label'; number: number; labels: string[] };

export interface DecisionStep extends DecisionResult {
  writes: DecisionWrite[];
}

/** `resolved` value for an issue tolva closed because its decision is no longer asked. */
export const withdrawn = 'withdrawn';

/** The id and topic of a step, before its outcome. */
export function summaryOf(id: string, { decision }: Ask) {
  return { id, topic: decision.topic, writes: [] };
}

/** Opens the issue asking a new decision. */
export function createStep(id: string, ask: Ask, inputs: DecisionInputs): DecisionStep {
  const mark = { ...versionOf(ask), since: inputs.now, asked: inputs.now };
  const draft = decisionDraft(id, ask, topicFor(ask, inputs), mark);
  const input = { title: titleOf(draft.title), body: issueBody(draft), labels: draft.labels };
  return { ...summaryOf(id, ask), outcome: 'created', writes: [{ kind: 'create', input }] };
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
  const fields = { title: titleOf(draft.title), body: issueBody(draft) };
  if (fields.title === issue.title && fields.body === issue.body) return [];
  return [{ kind: 'update', number: issue.number, fields, labels: [] } satisfies DecisionWrite];
}

/** Records `resolved` in the body's mark, comments, and closes or holds the issue. */
export function resolutionWrites(
  tracked: Tracked,
  resolved: string,
  comment: string,
  hold?: string,
) {
  const { issue, mark } = tracked;
  const body = issue.body.replace(decisionMarker(mark), decisionMarker({ ...mark, resolved }));
  const number = issue.number;
  const last: DecisionWrite = hold
    ? { kind: 'label', number, labels: [hold] }
    : { kind: 'close', number };
  return [
    { kind: 'update', number, fields: { title: issue.title, body }, labels: [] },
    { kind: 'comment', number, body: comment },
    last,
  ] satisfies DecisionWrite[];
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

const titleOf = (title: string) => outboundText(title, 200);
