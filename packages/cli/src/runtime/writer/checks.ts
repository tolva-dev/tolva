import {
  defaultWriteLimits,
  limitedBy,
  readDiscussion,
  unguarded,
  type Write,
  type WriteLimitName,
  type WriteObserved,
} from '@tolva/core';
import { slugOf, type ForgeView } from '@tolva/forge';
import type { EventRecorder } from '../history/events.ts';

/** Why the write is not allowed at all, or undefined when it may go on. */
export function refusal(write: Write, forge: ForgeView | undefined): string | undefined {
  if (!forge) return `no ${write.as} credential is available`;
  if (write.as === 'person' && write.kind !== 'answer')
    return 'only an answer is written as a person';
  if (write.kind === 'answer' && write.as !== 'person') return 'an answer is written as a person';
  if (write.as === 'person' && forge.identity?.kind === 'app')
    return 'an app cannot answer for a person';
  if (unguarded(write)) return `a ${write.kind} write needs the facts it expects`;
  return undefined;
}

export interface RateLimits {
  events: EventRecorder;
  limits?: Readonly<Record<WriteLimitName, number>> | undefined;
  clock?: (() => Date) | undefined;
}

/** Why the write is over a rate limit, counted from earlier `write` events of its repository. */
export function rateLimit(options: RateLimits, write: Write, forge: ForgeView): string | undefined {
  const { events, limits = defaultWriteLimits, clock = () => new Date() } = options;
  const scope = { repo: slugOf(forge.repo), run: events.run, now: clock() };
  return limitedBy(write, scope, limits, events.query);
}

/** Whether the forge, as just re-read, already holds what the write would make. */
export function unchanged(write: Write, observed: WriteObserved): boolean {
  if (write.kind === 'label') return labelsHeld(write.payload, observed.labels);
  if (write.kind === 'pull-body') return observed.body === write.payload.body;
  if (write.kind === 'issue-close') return observed.open === false;
  if (write.kind === 'issue-update') return issueHeld(write.payload, observed);
  if (write.kind === 'discussion-summary') return summaryHeld(write.payload, observed.body);
  return false;
}

function summaryHeld(
  { body, round, spec, plan }: { body: string; round: number; spec?: string; plan?: string },
  current: string | undefined,
): boolean {
  if (current === undefined) return false;
  const { mark, summary } = readDiscussion(current);
  return (
    summary === body.trim() && mark?.round === round && mark.spec === spec && mark.plan === plan
  );
}

function labelsHeld(
  { add, remove }: { add: string[]; remove: string[] },
  labels: readonly string[] | undefined,
): boolean {
  if (!labels) return false;
  return (
    add.every((label) => labels.includes(label)) && !remove.some((label) => labels.includes(label))
  );
}

function issueHeld(
  payload: { title?: string; body?: string; labels: string[] },
  observed: WriteObserved,
): boolean {
  const same = (key: 'title' | 'body') =>
    payload[key] === undefined || payload[key] === observed[key];
  return (
    same('title') &&
    same('body') &&
    labelsHeld({ add: payload.labels, remove: [] }, observed.labels)
  );
}
