import {
  smokeCase,
  type CapturedRun,
  type CaseResult,
  type ClaimCheck,
  type DifferentialResult,
  type RuntimeSide,
  type SmokeCheck,
  type SmokeResult,
} from '@tolva/core';
import type { PlannedCase } from './cases.ts';
import { captureAll, differentialResults } from './differential-capture.ts';
import type { PlannedDifferential } from './differential-plan.ts';
import { keeper, type Keep, type NamedRun } from './keep.ts';
import { inWorktree, runCases, type KeepAt, type Ran, type RunOptions } from './run.ts';
import { failed, headFailed, type SetupFailure } from './setup-failure.ts';

export interface Declared {
  cases: PlannedCase[];
  smoke: readonly SmokeCheck[];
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
  | SetupFailure;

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
  const head = await runDeclared(
    root,
    { revision: revisions.head, side: 'head' },
    declared,
    options,
  );
  if (head.status === 'setup-failed')
    return headFailed(root, revisions.base, head.reason, declared, options);
  const again = againOnBase(declared, head.result);
  const base = await runDeclared(root, { revision: revisions.base, side: 'base' }, again, options);
  if (base.status === 'setup-failed') return failed('base', base.reason, again);
  const cases = aligned(declared.cases, again.cases, base.result.cases);
  const smoke = aligned(declared.smoke, again.smoke, base.result.smoke);
  return ran(declared, head.result, { ...base.result, cases, smoke });
}

/** Runs the cases and smoke checks on `revision` alone; differential checks need a base. */
export async function runOnRevision(
  root: string,
  revision: string,
  declared: Declared,
  options: RunOptions,
): Promise<BothRuns> {
  const alone = { ...declared, differential: [] };
  const runs = await runDeclared(root, { revision, side: 'head' }, alone, options);
  if (runs.status === 'setup-failed') return failed('head', runs.reason, alone);
  return ran(alone, runs.result, { cases: [], smoke: [], differential: [] });
}

function ran(declared: Declared, head: Results, base: Results): BothRuns {
  return {
    status: 'ran',
    claims: declared.cases.map((c, i) => claimCheck(c, head.cases[i], base.cases[i])),
    smoke: declared.smoke.map((s, i) => smokeResult(s, head.smoke[i], base.smoke[i])),
    differential: differentialResults(declared.differential, head.differential, base.differential),
  };
}

/** The results of a rerun `subset`, at the positions of its items in `all`. */
function aligned<T>(all: readonly T[], subset: readonly T[], results: Results['cases']) {
  return all.map((item) => results[subset.indexOf(item)]);
}

/** Differential checks run first, right after the setup, so no case can change what they see. */
function runDeclared(
  root: string,
  { revision, side }: { revision: string; side: RuntimeSide },
  declared: Declared,
  options: RunOptions & { scratch?: string },
): Promise<Ran<Results>> {
  const runnable = [...declared.cases.map((c) => c.case), ...declared.smoke.map(smokeCase)];
  if (runnable.length === 0 && declared.differential.length === 0)
    return Promise.resolve({ status: 'ran', result: { cases: [], smoke: [], differential: [] } });
  return inWorktree(root, revision, options, async (shell, tree) => {
    const { scratch = tree, timeoutSeconds } = options;
    const keep = keeper(options.recorder, side, tree);
    const differential = await captureAll(declared.differential, {
      ...{ shell, tree, scratch, timeoutSeconds },
      ...(keep && { keep }),
    });
    const keepAt = keep && keepByIndex(keep, namedRuns(declared));
    const results = await runCases(runnable, shell, timeoutSeconds, options.judge, keepAt);
    const split = declared.cases.length;
    return { cases: results.slice(0, split), smoke: results.slice(split), differential };
  });
}

function namedRuns({ cases, smoke }: Declared): NamedRun[] {
  return [
    ...cases.map(({ feature, case: c }) => ({
      ...{ method: 'claim' as const, name: `${feature}: ${c.claim}`, command: c.run },
      ...(c.record && { files: c.record }),
    })),
    ...smoke.map((check) => ({
      ...{ method: 'smoke' as const, name: check.name, command: check.run },
      ...(check.record && { files: check.record }),
    })),
  ];
}

function keepByIndex(keep: Keep, runs: readonly NamedRun[]): KeepAt {
  return async (index, output) => {
    const run = runs[index];
    return run ? keep(run, output) : undefined;
  };
}

function againOnBase(declared: Declared, head: Results): Declared {
  return {
    cases: declared.cases.filter((c) => c.status === 'goal'),
    smoke: declared.smoke.filter((_, index) => head.smoke[index]?.status === 'fail'),
    differential: declared.differential,
  };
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
