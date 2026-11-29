import { fingerprintMarker, markOwn, outboundText, readFingerprint } from '@tolva/core';
import type { Forge, Issue } from '@tolva/forge';

/** What a feature wants an issue to say; the fingerprint decides which issue it is. */
export interface IssueDraft {
  fingerprint: string;
  title: string;
  body: string;
  /** Labels the issue must carry; labels people added stay. */
  labels: string[];
}

export type IssueOutcome = 'created' | 'updated' | 'unchanged' | 'deferred';

export interface IssueResult {
  fingerprint: string;
  outcome: IssueOutcome;
  /** Absent when the issue was deferred and does not exist yet. */
  number?: number;
}

export interface IssueGuard {
  /** New issues this run may open; drafts past it are deferred to a later run. */
  maxNew: number;
}

/**
 * Brings one open issue per draft, found by its fingerprint among open issues carrying the
 * label, up to date: updates it in place, or opens it while the guard allows. Quiet by default.
 */
export async function upsertIssues(
  forge: Forge,
  label: string,
  drafts: readonly IssueDraft[],
  guard: IssueGuard = { maxNew: 1 },
): Promise<IssueResult[]> {
  const existing = new Map(
    (await forge.openIssues(label)).map((issue) => [readFingerprint(issue.body), issue]),
  );
  return drafts.reduce<Promise<IssueResult[]>>(async (pending, draft) => {
    const results = await pending;
    const mayCreate = results.filter(isCreated).length < guard.maxNew;
    return [...results, await upsertOne(forge, draft, existing.get(draft.fingerprint), mayCreate)];
  }, Promise.resolve([]));
}

/** The issue body tolva writes: sanitized content, the fingerprint, and tolva's own marker. */
export function issueBody(draft: IssueDraft): string {
  const content = outboundText(draft.body, bodyLimit);
  return markOwn(`${content}\n\n${fingerprintMarker(draft.fingerprint)}`);
}

const bodyLimit = 60_000;
const titleLimit = 200;

const isCreated = (result: IssueResult) => result.outcome === 'created';

async function upsertOne(
  forge: Forge,
  draft: IssueDraft,
  issue: Issue | undefined,
  mayCreate: boolean,
): Promise<IssueResult> {
  const fields = { title: outboundText(draft.title, titleLimit), body: issueBody(draft) };
  if (issue)
    return { fingerprint: draft.fingerprint, ...(await refresh(forge, issue, draft, fields)) };
  if (!mayCreate) return { fingerprint: draft.fingerprint, outcome: 'deferred' };
  const created = await forge.createIssue({ ...fields, labels: draft.labels });
  return { fingerprint: draft.fingerprint, outcome: 'created', number: created.number };
}

async function refresh(
  forge: Forge,
  issue: Issue,
  draft: IssueDraft,
  fields: { title: string; body: string },
): Promise<{ outcome: IssueOutcome; number: number }> {
  const missing = draft.labels.filter((label) => !issue.labels.includes(label));
  const same = issue.title === fields.title && issue.body === fields.body;
  if (same && missing.length === 0) return { outcome: 'unchanged', number: issue.number };
  if (!same) await forge.updateIssue(issue.number, fields);
  if (missing.length > 0) await forge.addLabels(issue.number, missing);
  return { outcome: 'updated', number: issue.number };
}
