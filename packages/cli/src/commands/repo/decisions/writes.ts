import {
  renderTitle,
  revisionOf,
  type DecisionMark,
  type Topic,
  type Write,
  type WriteExpected,
  type WriteKind,
  type WriteOf,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { issueBody } from '@tolva/runtime/issues/issues.ts';
import type { Ask } from './asks.ts';
import { decisionDraft } from './body.ts';
import type { Tracked } from './plan.ts';

export const tolva = { as: 'tolva', source: { command: 'repo:decisions' } } as const;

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

function issueWrite<K extends WriteKind>(
  kind: K,
  issue: Issue,
  payload: WriteOf<K>['payload'],
  expected: WriteExpected,
): WriteOf<K> {
  const subject = { kind: 'issue' as const, number: issue.number };
  return { kind, subject, payload, expected, ...tolva } as WriteOf<K>;
}

/** The ask's version as an optional field. */
export function versionOf({ decision }: Ask): { version?: string } {
  return decision.version === undefined ? {} : { version: decision.version };
}
