import {
  readFingerprint,
  renderIssueBody,
  renderTitle,
  repositorySubject,
  revisionOf,
  type WriteOf,
  type WriteSource,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';

/** What a feature wants an issue to say; the fingerprint decides which issue it is. */
export interface IssueDraft {
  fingerprint: string;
  title: string;
  body: string;
  /** Labels the issue must carry; labels people added stay. */
  labels: string[];
  /** tolva's own hidden markers, written after the sanitized body. */
  markers?: string[];
}

export type IssueOutcome = 'created' | 'updated' | 'unchanged' | 'deferred' | 'closed';

export interface IssueResult {
  fingerprint: string;
  outcome: IssueOutcome;
  /** Absent when the issue does not exist yet: deferred, or created on a dry run. */
  number?: number;
}

export interface IssueGuard {
  /** New issues this run may open; drafts past it are deferred to a later run. */
  maxNew: number;
  /** Close open issues whose fingerprint no draft holds any more. */
  closeMissing?: boolean;
}

/** The write a step needs, if any, for the writer to render and perform. */
export type IssueWrite = WriteOf<'issue-create'> | WriteOf<'issue-update'> | WriteOf<'issue-close'>;

export interface IssueStep extends IssueResult {
  write?: IssueWrite;
}

/** Decides, without I/O, how the open issues carrying a label become the drafts. */
export function planIssues(
  open: readonly Issue[],
  drafts: readonly IssueDraft[],
  guard: IssueGuard = { maxNew: 1 },
  source: WriteSource = { command: 'issues' },
): IssueStep[] {
  const existing = byFingerprint(open);
  const steps = drafts.reduce<IssueStep[]>((planned, draft) => {
    const mayCreate = planned.filter(isCreated).length < guard.maxNew;
    return [...planned, stepFor(draft, existing.get(draft.fingerprint), mayCreate, source)];
  }, []);
  return guard.closeMissing ? [...steps, ...closeSteps(existing, drafts, source)] : steps;
}

/** The issue body tolva writes: sanitized content, the markers, and tolva's own marker. */
export function issueBody(draft: IssueDraft): string {
  return renderIssueBody(draft.body, draft.fingerprint, draft.markers);
}

const isCreated = (step: IssueResult) => step.outcome === 'created';

function byFingerprint(open: readonly Issue[]): Map<string, Issue> {
  return new Map(
    open.flatMap((issue) => {
      const fingerprint = readFingerprint(issue.body);
      return fingerprint === undefined ? [] : [[fingerprint, issue] as const];
    }),
  );
}

function stepFor(
  draft: IssueDraft,
  issue: Issue | undefined,
  mayCreate: boolean,
  source: WriteSource,
): IssueStep {
  const { fingerprint, title, body, labels } = draft;
  if (issue) return { fingerprint, number: issue.number, ...refresh(issue, draft, source) };
  if (!mayCreate) return { fingerprint, outcome: 'deferred' };
  const payload = { fingerprint, title, body, labels };
  const write = { kind: 'issue-create', subject: repositorySubject, payload, expected: {} };
  return {
    fingerprint,
    outcome: 'created',
    write: { ...write, as: 'tolva', source } as IssueWrite,
  };
}

function refresh(issue: Issue, draft: IssueDraft, source: WriteSource) {
  const labels = draft.labels.filter((label) => !issue.labels.includes(label));
  const same = issue.title === renderTitle(draft.title) && issue.body === issueBody(draft);
  if (same && labels.length === 0) return { outcome: 'unchanged' as const };
  const text = same ? {} : { title: draft.title, body: draft.body };
  const payload = { fingerprint: draft.fingerprint, labels, ...text };
  return { outcome: 'updated' as const, write: issueWrite('issue-update', issue, payload, source) };
}

function closeSteps(
  existing: Map<string, Issue>,
  drafts: readonly IssueDraft[],
  source: WriteSource,
): IssueStep[] {
  const wanted = new Set(drafts.map((draft) => draft.fingerprint));
  return [...existing]
    .filter(([fingerprint]) => !wanted.has(fingerprint))
    .map(([fingerprint, issue]) => ({
      fingerprint,
      outcome: 'closed',
      number: issue.number,
      write: issueWrite('issue-close', issue, { fingerprint }, source),
    }));
}

/** A write on an open issue, expecting the body it was planned against. */
function issueWrite<K extends 'issue-update' | 'issue-close'>(
  kind: K,
  issue: Issue,
  payload: WriteOf<K>['payload'],
  source: WriteSource,
): WriteOf<K> {
  const subject = { kind: 'issue' as const, number: issue.number };
  const expected = { revision: revisionOf(issue.body) };
  return { kind, subject, payload, expected, as: 'tolva', source } as WriteOf<K>;
}
