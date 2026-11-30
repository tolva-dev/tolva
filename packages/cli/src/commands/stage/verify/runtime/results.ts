import type { RuntimeResults } from '@tolva/core';
import type { BothRuns, Declared } from './runs.ts';

/** What the runs give the run log: their results, or what a failed setup kept from running. */
export function runtimeResults(runs: BothRuns): RuntimeResults {
  if (runs.status === 'ran') return { claims: runs.claims, smoke: runs.smoke };
  const { side, reason, declared } = runs;
  return { claims: [], smoke: [], errored: { side, reason, ...namesOf(declared) } };
}

function namesOf(declared: Declared) {
  const claims = declared.cases.map((c) => ({ feature: c.feature, claim: c.case.claim }));
  const distinct = new Map(claims.map((claim) => [`${claim.feature}\0${claim.claim}`, claim]));
  return { claims: [...distinct.values()], smoke: declared.smoke.map((check) => check.name) };
}
