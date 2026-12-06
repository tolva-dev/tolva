import { areasOf, decideLand, updateTypeOf, type LandRule, type UpdateBot } from '@tolva/core';
import { gateNote, type ForgeView, type Gate, type PullRequestDetails } from '@tolva/forge';
import { originOf } from '@tolva/ci/commands/stage/verify/origin.ts';

/** What a land rule is matched against, besides the pull request itself. */
export interface LandRules {
  rules: LandRule[];
  areas: Record<string, string[]> | undefined;
  bots: readonly UpdateBot[];
}

export type Waiting = { state: 'deciding' | 'pending' | 'blocked'; reason: string };

export function isVerified(checks: Gate[]): boolean {
  return checks.some((c) => c.name === 'tolva/verify' && c.conclusion === 'success');
}

/** The land decision for the pull request under the rules. */
export async function landDecision(pull: PullRequestDetails, forge: ForgeView, land: LandRules) {
  const changed = land.areas ? await forge.changedFiles(pull.number) : [];
  const facts = {
    origin: originOf(pull, land.bots, forge.repo),
    update: updateTypeOf(pull.title),
    author: pull.author,
    labels: pull.labels,
    areas: land.areas ? areasOf(changed, land.areas) : [],
  };
  return { ...decideLand(land.rules, facts), origin: facts.origin };
}

const decision = 'needs a decision';

/** The shared verdicts on the head as Land reads them: a decision or a review that has not passed. */
export function waitingOn(checks: Gate[]): Waiting | undefined {
  const status = (name: string) => checks.find((check) => check.name === name);
  const decided = ['tolva/verify', 'tolva/review'].find((name) => awaitsDecision(status(name)));
  if (decided) return { state: 'deciding', reason: `${decided} needs a decision from a person` };
  const review = status('tolva/review');
  if (review?.conclusion === 'failure')
    return { state: 'blocked', reason: 'tolva/review failed on this head' };
  if (review?.conclusion === 'pending')
    return { state: 'pending', reason: 'tolva/review is still running' };
  return undefined;
}

/** Whether verification of the head is still running: its status pending, or CI still going. */
export function isVerifying(checks: Gate[]): boolean {
  const verify = checks.find((check) => check.name === 'tolva/verify');
  if (verify) return verify.conclusion === 'pending' && !awaitsDecision(verify);
  return checks.some((check) => check.conclusion === 'pending');
}

/** A status says so in its description, a check run in its title. */
function awaitsDecision(gate: Gate | undefined): boolean {
  return gate !== undefined && (gateNote(gate)?.includes(decision) ?? false);
}
