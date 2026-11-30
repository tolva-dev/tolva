import {
  smokeCase,
  type CaseResult,
  type ClaimCheck,
  type RuntimeSide,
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
  | { status: 'setup-failed'; side: RuntimeSide; reason: string; declared: Declared };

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
  if (head.status === 'setup-failed') return failed('head', head.reason, declared);
  const again = againOnBase(declared, head.results);
  const base = await runDeclared(root, revisions.base, again, options);
  if (base.status === 'setup-failed') return failed('base', base.reason, again);
  const cases = aligned(declared.cases, again.cases, base.results.cases);
  const smoke = aligned(declared.smoke, again.smoke, base.results.smoke);
  return ran(declared, head.results, { cases, smoke });
}

/** Runs everything declared on `revision` alone, with no base to tell its results apart from. */
export async function runOnRevision(
  root: string,
  revision: string,
  declared: Declared,
  options: RunOptions,
): Promise<BothRuns> {
  const runs = await runDeclared(root, revision, declared, options);
  if (runs.status === 'setup-failed') return failed('head', runs.reason, declared);
  return ran(declared, runs.results, { cases: [], smoke: [] });
}

function ran(declared: Declared, head: Results, base: Results): BothRuns {
  return {
    status: 'ran',
    claims: declared.cases.map((c, i) => claimCheck(c, head.cases[i], base.cases[i])),
    smoke: declared.smoke.map((s, i) => smokeResult(s, head.smoke[i], base.smoke[i])),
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

function failed(side: RuntimeSide, reason: string, declared: Declared): BothRuns {
  return { status: 'setup-failed', side, reason: `on the ${side}, ${reason}`, declared };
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
