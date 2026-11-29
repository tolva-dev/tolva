import type { Forge } from '@tolva/forge';
import {
  planIssues,
  type IssueDraft,
  type IssueGuard,
  type IssueResult,
  type IssueStep,
} from './issue-plan.ts';

export {
  issueBody,
  planIssues,
  type IssueDraft,
  type IssueGuard,
  type IssueOutcome,
  type IssueResult,
  type IssueStep,
} from './issue-plan.ts';

/**
 * Brings one open issue per draft, found by its fingerprint among open issues carrying the
 * label, up to date: updates it in place, or opens it while the guard allows. Quiet by default.
 * With `closeMissing`, it also closes the open issues no draft holds any more.
 */
export async function upsertIssues(
  forge: Forge,
  label: string,
  drafts: readonly IssueDraft[],
  guard: IssueGuard = { maxNew: 1 },
): Promise<IssueResult[]> {
  return applyIssueSteps(forge, planIssues(await forge.openIssues(label), drafts, guard));
}

/** Performs the planned writes one at a time and reports each step without its write. */
export async function applyIssueSteps(
  forge: Forge,
  steps: readonly IssueStep[],
): Promise<IssueResult[]> {
  return steps.reduce<Promise<IssueResult[]>>(
    async (pending, step) => [...(await pending), await applyStep(forge, step)],
    Promise.resolve([]),
  );
}

/** A step as a result, without its write. */
export function resultOf({ fingerprint, outcome, number }: IssueStep): IssueResult {
  return number === undefined ? { fingerprint, outcome } : { fingerprint, outcome, number };
}

async function applyStep(forge: Forge, step: IssueStep): Promise<IssueResult> {
  const { write } = step;
  if (write?.kind === 'create')
    return { ...resultOf(step), number: (await forge.createIssue(write.input)).number };
  if (write?.kind === 'close') await forge.updateIssue(write.number, { state: 'closed' });
  if (write?.kind === 'update') {
    if (write.fields) await forge.updateIssue(write.number, write.fields);
    if (write.labels.length > 0) await forge.addLabels(write.number, write.labels);
  }
  return resultOf(step);
}
