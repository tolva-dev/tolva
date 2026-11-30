import { fingerprintMarker, markOwn, outboundText, readFingerprint } from '@tolva/core';
import type { Issue, IssueInput } from '@tolva/forge';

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

/** The forge write a step needs, if any. */
export type IssueWrite =
  | { kind: 'create'; input: IssueInput }
  | { kind: 'update'; number: number; fields?: { title: string; body: string }; labels: string[] }
  | { kind: 'close'; number: number };

export interface IssueStep extends IssueResult {
  write?: IssueWrite;
}

/** Decides, without I/O, how the open issues carrying a label become the drafts. */
export function planIssues(
  open: readonly Issue[],
  drafts: readonly IssueDraft[],
  guard: IssueGuard = { maxNew: 1 },
): IssueStep[] {
  const existing = byFingerprint(open);
  const steps = drafts.reduce<IssueStep[]>((planned, draft) => {
    const mayCreate = planned.filter(isCreated).length < guard.maxNew;
    return [...planned, stepFor(draft, existing.get(draft.fingerprint), mayCreate)];
  }, []);
  return guard.closeMissing ? [...steps, ...closeSteps(existing, drafts)] : steps;
}

/** The issue body tolva writes: sanitized content, the fingerprint, and tolva's own marker. */
export function issueBody(draft: IssueDraft): string {
  const content = outboundText(draft.body, bodyLimit);
  const markers = [...(draft.markers ?? []), fingerprintMarker(draft.fingerprint)];
  return markOwn([content, ...markers].join('\n\n'));
}

const bodyLimit = 60_000;
const titleLimit = 200;

const isCreated = (step: IssueResult) => step.outcome === 'created';

function byFingerprint(open: readonly Issue[]): Map<string, Issue> {
  return new Map(
    open.flatMap((issue) => {
      const fingerprint = readFingerprint(issue.body);
      return fingerprint === undefined ? [] : [[fingerprint, issue] as const];
    }),
  );
}

function stepFor(draft: IssueDraft, issue: Issue | undefined, mayCreate: boolean): IssueStep {
  const { fingerprint } = draft;
  const fields = { title: outboundText(draft.title, titleLimit), body: issueBody(draft) };
  if (issue) return { fingerprint, number: issue.number, ...refresh(issue, draft, fields) };
  if (!mayCreate) return { fingerprint, outcome: 'deferred' };
  return {
    fingerprint,
    outcome: 'created',
    write: { kind: 'create', input: { ...fields, labels: draft.labels } },
  };
}

function refresh(issue: Issue, draft: IssueDraft, fields: { title: string; body: string }) {
  const labels = draft.labels.filter((label) => !issue.labels.includes(label));
  const same = issue.title === fields.title && issue.body === fields.body;
  if (same && labels.length === 0) return { outcome: 'unchanged' as const };
  const write = { kind: 'update' as const, number: issue.number, labels };
  return { outcome: 'updated' as const, write: same ? write : { ...write, fields } };
}

function closeSteps(existing: Map<string, Issue>, drafts: readonly IssueDraft[]): IssueStep[] {
  const wanted = new Set(drafts.map((draft) => draft.fingerprint));
  return [...existing]
    .filter(([fingerprint]) => !wanted.has(fingerprint))
    .map(([fingerprint, issue]) => ({
      fingerprint,
      outcome: 'closed',
      number: issue.number,
      write: { kind: 'close', number: issue.number },
    }));
}
