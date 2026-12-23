import type { RunEvent } from '@tolva/core';
import { detectors, onHead } from './detect.ts';
import { actionFor, waitingReasons, type WaitingReason } from './reasons.ts';
import { pullResults, type PullResults } from './results.ts';

/** A pull request that waits for a person, why, and what to do about it. */
export interface WaitingPull {
  repo: string;
  number: number;
  reason: WaitingReason;
  /** What the stage that stopped said. */
  detail: string;
  action: string;
  head: string;
  /** When a run first saw this head: how long it has waited at least. */
  since: string;
}

/**
 * Every open pull request that needs a person, from the newest `stage:land`, `stage:review`, and
 * `stage:revise` results in the run log, oldest wait first; a pull request with an outcome is settled.
 */
export function waitingPulls(events: readonly RunEvent[], now: Date): WaitingPull[] {
  const settled = new Set(events.flatMap(settledKey));
  return pullResults(events)
    .filter((pull) => !settled.has(keyOf(pull.repo, pull.number)))
    .flatMap((pull) => waitingOf(pull, now))
    .sort((a, b) => a.since.localeCompare(b.since));
}

function waitingOf(pull: PullResults, now: Date): WaitingPull[] {
  const head = pull.land?.head ?? pull.review?.head ?? pull.revise?.head ?? '';
  if (finished.has(pull.land?.step.state ?? '')) return [];
  const since = pull.firstSeen.get(head) ?? now.toISOString();
  const seen = onHead(pull, head, ageDays(since, now));
  const found = waitingReasons
    .map((reason) => [reason, detectors[reason](seen)] as const)
    .find(([, detail]) => detail !== undefined);
  if (!found) return [];
  const [reason, detail = ''] = found;
  const action = actionFor(reason, pull.number);
  return [{ repo: pull.repo, number: pull.number, reason, detail, action, head, since }];
}

/** States in which nothing waits for a person, or a person already chose. */
const finished = new Set(['merged', 'closed', 'settled', 'rejected', 'draft', 'held']);

function ageDays(since: string, now: Date): number {
  return (now.getTime() - Date.parse(since)) / 86_400_000;
}

function settledKey({ kind, repo, subject }: RunEvent): string[] {
  return kind === 'pull/outcome' && subject.number ? [keyOf(repo, subject.number)] : [];
}

function keyOf(repo: string, number: number): string {
  return `${repo}#${number}`;
}

/** The waiting pull requests in groups by reason, in the order of `waitingReasons`, empty ones left out. */
export function byReason(waiting: readonly WaitingPull[]): [WaitingReason, WaitingPull[]][] {
  return waitingReasons
    .map((reason) => [reason, waiting.filter((pull) => pull.reason === reason)] as const)
    .filter(([, pulls]) => pulls.length > 0)
    .map(([reason, pulls]) => [reason, pulls]);
}
