import { writeEffect, type Effect, type WriteSource } from '@tolva/core';
import type { WriteAccess } from '../writer/access.ts';
import { throwFailure, type Writer, type Written } from '../writer/writer.ts';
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
  type IssueWrite,
} from './issue-plan.ts';

export interface AppliedIssues {
  issues: IssueResult[];
  effects: Effect[];
}

/**
 * Brings one open issue per draft, found by its fingerprint among open issues carrying the
 * label, up to date: updates it in place, or opens it while the guard allows. Quiet by default.
 * With `closeMissing`, it also closes the open issues no draft holds any more.
 */
export async function upsertIssues(
  { view, writer }: WriteAccess,
  label: string,
  drafts: readonly IssueDraft[],
  guard: IssueGuard = { maxNew: 1 },
  source: WriteSource = { command: 'issues' },
): Promise<AppliedIssues> {
  return applyIssueSteps(writer, planIssues(await view.openIssues(label), drafts, guard, source));
}

/** Hands the planned writes to the writer one step at a time and reports each step. */
export async function applyIssueSteps(
  writer: Writer,
  steps: readonly IssueStep[],
): Promise<AppliedIssues> {
  const applied = await steps.reduce<Promise<{ step: IssueStep; record?: Written }[]>>(
    async (pending, step) => [...(await pending), { step, ...(await written(writer, step)) }],
    Promise.resolve([]),
  );
  const records = applied.flatMap(({ record }) => (record ? [record] : []));
  throwFailure(records);
  return {
    issues: applied.map(({ step, record }) =>
      resultOf(deferredWhenLimited(step, record), record?.number),
    ),
    effects: records.map(writeEffect),
  };
}

/** A step as a result, without its write; `created` is the number a create opened. */
export function resultOf({ fingerprint, outcome, number }: IssueStep, created?: number) {
  const known = number ?? created;
  return known === undefined ? { fingerprint, outcome } : { fingerprint, outcome, number: known };
}

/** A create the writer limited did not happen: it waits for a later run, as the guard's would. */
function deferredWhenLimited(step: IssueStep, record: Written | undefined): IssueStep {
  return record?.outcome === 'limited'
    ? { fingerprint: step.fingerprint, outcome: 'deferred' }
    : step;
}

async function written(writer: Writer, step: IssueStep): Promise<{ record?: Written }> {
  if (!step.write) return {};
  const [record] = await writer.write([step.write]);
  return record ? { record } : {};
}
