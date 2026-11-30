import type { EventKind } from '../events/event-payloads.ts';
import type { RunEvent } from '../events/run-event.ts';
import type { Origin } from '../flow/change.ts';
import {
  observationsOf,
  pullKey,
  sourcesOf,
  type Fact,
  type Observation,
  type PullSource,
} from './observations.ts';

/** Pull requests per fact for one repository, origin, and rule, with the rates trust reads. */
export interface RateRow extends Record<Fact, number> {
  repo: string;
  /** `unknown` when nothing in the log says who sent the pull request. */
  origin: Origin | 'unknown';
  /** The rule an Improve pull request fixed; null for other origins. */
  rule: string | null;
  /** merged / (merged + closed). */
  mergeRate: number | null;
  /** reverted / merged. */
  revertRate: number | null;
  /** Pull requests whose verdict a person accepted or rejected / judged. */
  overrideRate: number | null;
  /** Verdict decisions answered with accept / asked: how often decide ends in accept. */
  acceptRate: number | null;
}

/** The run log kinds rates read. */
export const rateKinds: readonly EventKind[] = [
  'write',
  'pull/outcome',
  'verdict',
  'decision/asked',
  'decision/answered',
];

/** Rates per repository, origin, and rule over the events since `since`, busiest first. */
export function ratesOf(events: readonly RunEvent[], since: string): RateRow[] {
  const sources = sourcesOf(events);
  const groups = Map.groupBy(observationsOf(events, since), (each) =>
    groupKey(each, sources.get(pullKey(each.repo, each.pull))),
  );
  return [...groups.values()]
    .map((group) => rowOf(group, sources))
    .sort((a, b) => weight(b) - weight(a) || groupText(a).localeCompare(groupText(b)));
}

function rowOf(group: Observation[], sources: Map<string, PullSource>): RateRow {
  const [first] = group as [Observation];
  const source = sources.get(pullKey(first.repo, first.pull));
  const count = (fact: Fact) =>
    new Set(group.filter((each) => each.fact === fact).map((each) => each.pull)).size;
  const counts = Object.fromEntries(facts.map((fact) => [fact, count(fact)])) as Record<
    Fact,
    number
  >;
  return {
    repo: first.repo,
    origin: source?.origin ?? 'unknown',
    rule: source?.rule ?? null,
    ...counts,
    mergeRate: ratio(counts.merged, counts.merged + counts.closed),
    revertRate: ratio(counts.reverted, counts.merged),
    overrideRate: ratio(overridden(group), counts.judged),
    acceptRate: ratio(counts.accepted, counts.asked),
  };
}

const facts: readonly Fact[] = [
  'opened',
  'merged',
  'closed',
  'reverted',
  'judged',
  'asked',
  'accepted',
  'rejected',
];

function overridden(group: readonly Observation[]): number {
  const answered = group.filter((each) => each.fact === 'accepted' || each.fact === 'rejected');
  return new Set(answered.map((each) => each.pull)).size;
}

function ratio(part: number, whole: number): number | null {
  return whole === 0 ? null : part / whole;
}

function groupKey(observation: Observation, source: PullSource | undefined): string {
  return [observation.repo, source?.origin ?? 'unknown', source?.rule ?? ''].join('\0');
}

function weight(row: RateRow): number {
  return row.opened + row.merged + row.closed + row.judged;
}

function groupText(row: RateRow): string {
  return [row.repo, row.origin, row.rule ?? ''].join('\0');
}
