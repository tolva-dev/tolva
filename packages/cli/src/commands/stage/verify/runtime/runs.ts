import {
  smokeCase,
  type CaseResult,
  type ClaimCheck,
  type SmokeCheck,
  type SmokeResult,
} from '@tolva/core';
import type { PlannedCase } from './cases.ts';
import { runCasesAt, type RunOptions } from './run.ts';

export interface Declared {
  cases: PlannedCase[];
  smoke: SmokeCheck[];
}

export interface RuntimeRevisions {
  /** Where the cases are read from: the base branch, never the pull request. */
  policy: string;
  head: string;
  base: string;
}

export type BothRuns =
  | { status: 'ran'; claims: ClaimCheck[]; smoke: SmokeResult[] }
  | { status: 'setup-failed'; reason: string };

interface Results {
  cases: (CaseResult | undefined)[];
  smoke: (CaseResult | undefined)[];
}

/**
 * Runs everything declared on the head, then on the base the `goal` cases and the smoke checks
 * the head failed, so each can be told apart from what the base already did.
 */
export async function runOnHeadAndBase(
  root: string,
  revisions: RuntimeRevisions,
  declared: Declared,
  options: RunOptions,
): Promise<BothRuns> {
  const head = await runDeclared(root, revisions.head, declared, options);
  if (head.status === 'setup-failed') return failed('head', head.reason);
  const again = againOnBase(declared, head.results);
  const base = await runDeclared(root, revisions.base, again, options);
  if (base.status === 'setup-failed') return failed('base', base.reason);
  const caseBase = aligned(declared.cases, again.cases, base.results.cases);
  const smokeBase = aligned(declared.smoke, again.smoke, base.results.smoke);
  return {
    status: 'ran',
    claims: declared.cases.map((c, i) => claimCheck(c, head.results.cases[i], caseBase[i])),
    smoke: declared.smoke.map((s, i) => smokeResult(s, head.results.smoke[i], smokeBase[i])),
  };
}

/** The results of a rerun `subset`, at the positions of its items in `all`. */
function aligned<T>(all: readonly T[], subset: readonly T[], results: Results['cases']) {
  return all.map((item) => results[subset.indexOf(item)]);
}

async function runDeclared(
  root: string,
  revision: string,
  declared: Declared,
  options: RunOptions,
) {
  const runnable = [...declared.cases.map((c) => c.case), ...declared.smoke.map(smokeCase)];
  if (runnable.length === 0) return { status: 'ran' as const, results: { cases: [], smoke: [] } };
  const runs = await runCasesAt(root, revision, runnable, options);
  if (runs.status === 'setup-failed') return runs;
  const split = declared.cases.length;
  const results = { cases: runs.results.slice(0, split), smoke: runs.results.slice(split) };
  return { status: 'ran' as const, results };
}

function againOnBase(declared: Declared, head: Results): Declared {
  return {
    cases: declared.cases.filter((c) => c.status === 'goal'),
    smoke: declared.smoke.filter((_, index) => head.smoke[index]?.status === 'fail'),
  };
}

function failed(where: string, reason: string): BothRuns {
  return { status: 'setup-failed', reason: `on the ${where}, ${reason}` };
}

const didNotRun: CaseResult = { status: 'fail', reason: 'did not run' };

function claimCheck(planned: PlannedCase, head?: CaseResult, base?: CaseResult): ClaimCheck {
  const { feature, status, path } = planned;
  const { claim, run } = planned.case;
  return { feature, status, claim, run, path, head: head ?? didNotRun, ...(base && { base }) };
}

function smokeResult(check: SmokeCheck, head?: CaseResult, base?: CaseResult): SmokeResult {
  return { name: check.name, run: check.run, head: head ?? didNotRun, ...(base && { base }) };
}
