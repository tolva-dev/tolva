import type { RuntimeResults } from '@tolva/core';
import type { BothRuns, Declared } from './runs.ts';
import { headOnlyDifferential, headOnlySmoke, type SetupFailure } from './setup-failure.ts';

/** What the runs give the run log: their results, or what a failed setup kept from running. */
export function runtimeResults(runs: BothRuns): RuntimeResults {
  if (runs.status === 'ran')
    return { claims: runs.claims, smoke: runs.smoke, differential: runs.differential };
  return runs.onlyHead ? headOnlyResults(runs) : erroredResults(runs, runs.declared);
}

/** The smoke and differential checks the head's setup broke, and the claims it kept from running. */
function headOnlyResults(failure: SetupFailure): RuntimeResults {
  const claimsOnly = { ...failure.declared, smoke: [], differential: [] };
  return {
    ...erroredResults(failure, claimsOnly),
    smoke: headOnlySmoke(failure),
    differential: headOnlyDifferential(failure),
  };
}

function erroredResults(failure: SetupFailure, declared: Declared): RuntimeResults {
  const { side, reason } = failure;
  return {
    claims: [],
    smoke: [],
    differential: [],
    errored: { side, reason, ...namesOf(declared) },
  };
}

function namesOf(declared: Declared) {
  const claims = declared.cases.map((c) => ({ feature: c.feature, claim: c.case.claim }));
  const distinct = new Map(claims.map((claim) => [`${claim.feature}\0${claim.claim}`, claim]));
  const differential = declared.differential.map(({ check, input }) => ({
    name: check.name,
    ...(input && { input }),
  }));
  return { claims: [...distinct.values()], smoke: declared.smoke.map((c) => c.name), differential };
}
