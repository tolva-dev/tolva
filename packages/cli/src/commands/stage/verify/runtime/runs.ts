import {
  smokeCase,
  type CapturedRun,
  type CaseResult,
  type ClaimCheck,
  type DifferentialResult,
  type SmokeCheck,
  type SmokeResult,
} from '@tolva/core';
import type { PlannedCase } from './cases.ts';
import { captureAll, differentialResults } from './differential-capture.ts';
import type { PlannedDifferential } from './differential-plan.ts';
import { inWorktree, runCases, type Ran, type RunOptions } from './run.ts';

export interface Declared {
  cases: PlannedCase[];
  smoke: SmokeCheck[];
  differential: PlannedDifferential[];
}

export interface RuntimeRevisions {
  /** Where the cases are read from: the base branch, never the pull request. */
  policy: string;
  head: string;
  base: string;
}

export type BothRuns =
  | {
      status: 'ran';
      claims: ClaimCheck[];
      smoke: SmokeResult[];
      differential: DifferentialResult[];
    }
  | { status: 'setup-failed'; reason: string };

interface Results {
  cases: (CaseResult | undefined)[];
  smoke: (CaseResult | undefined)[];
  differential: CapturedRun[];
}

/**
 * Runs everything declared on the head, then on the base the `goal` cases, the smoke checks the
 * head failed, and every differential check, so each can be told apart from what the base did.
 * `scratch` holds the differential inputs and outputs, at the same paths on both sides.
 */
export async function runOnHeadAndBase(
  root: string,
  revisions: RuntimeRevisions,
  declared: Declared,
  options: RunOptions & { scratch?: string },
): Promise<BothRuns> {
  const head = await runDeclared(root, revisions.head, declared, options);
  if (head.status === 'setup-failed') return failed('head', head.reason);
  const again = againOnBase(declared, head.result);
  const base = await runDeclared(root, revisions.base, again, options);
  if (base.status === 'setup-failed') return failed('base', base.reason);
  const caseBase = aligned(declared.cases, again.cases, base.result.cases);
  const smokeBase = aligned(declared.smoke, again.smoke, base.result.smoke);
  const { differential } = declared;
  return {
    status: 'ran',
    claims: declared.cases.map((c, i) => claimCheck(c, head.result.cases[i], caseBase[i])),
    smoke: declared.smoke.map((s, i) => smokeResult(s, head.result.smoke[i], smokeBase[i])),
    differential: differentialResults(
      differential,
      head.result.differential,
      base.result.differential,
    ),
  };
}

/** The results of a rerun `subset`, at the positions of its items in `all`. */
function aligned<T>(all: readonly T[], subset: readonly T[], results: Results['cases']) {
  return all.map((item) => results[subset.indexOf(item)]);
}

/** Differential checks run first, right after the setup, so no case can change what they see. */
function runDeclared(
  root: string,
  revision: string,
  declared: Declared,
  options: RunOptions & { scratch?: string },
): Promise<Ran<Results>> {
  const runnable = [...declared.cases.map((c) => c.case), ...declared.smoke.map(smokeCase)];
  if (runnable.length === 0 && declared.differential.length === 0)
    return Promise.resolve({ status: 'ran', result: { cases: [], smoke: [], differential: [] } });
  return inWorktree(root, revision, options, async (shell, tree) => {
    const { scratch = tree, timeoutSeconds } = options;
    const differential = await captureAll(declared.differential, {
      shell,
      tree,
      scratch,
      timeoutSeconds,
    });
    const results = await runCases(runnable, shell, timeoutSeconds);
    const split = declared.cases.length;
    return { cases: results.slice(0, split), smoke: results.slice(split), differential };
  });
}

function againOnBase(declared: Declared, head: Results): Declared {
  return {
    cases: declared.cases.filter((c) => c.status === 'goal'),
    smoke: declared.smoke.filter((_, index) => head.smoke[index]?.status === 'fail'),
    differential: declared.differential,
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
