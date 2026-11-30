import type { EventReader } from '../events/query.ts';
import type { RunEvent } from '../events/run-event.ts';
import type { Write } from '../writes/write.ts';
import { lowered } from './lower.ts';
import { counterRows } from './spent.ts';
import {
  writeLimitNames,
  writeLimitRules as rules,
  type LimitScope,
  type WriteLimitName,
  type WriteLimitRule as Rule,
} from './write-limit-rules.ts';

export { writeLimitNames, type LimitScope, type WriteLimitName };

/** `writes.limits` in the owner config, and in a repository's config, which may only lower it. */
export type WriteLimits = Partial<Record<WriteLimitName, number | undefined>>;

/** One new issue per run; one decision issue per repository per day; one comment per subject, head, and source. */
export const defaultWriteLimits: Readonly<Record<WriteLimitName, number>> = {
  'issue-create': 1,
  'decision-issue': 1,
  comment: 1,
};

/** The limits in force: the owner's over the defaults, lowered by the repository's. */
export function writeLimitsOf(
  owner?: WriteLimits,
  repo?: WriteLimits,
): Record<WriteLimitName, number> {
  const limitOf = (name: WriteLimitName) =>
    lowered(owner?.[name] ?? defaultWriteLimits[name], repo?.[name]) ?? defaultWriteLimits[name];
  return Object.fromEntries(writeLimitNames.map((name) => [name, limitOf(name)])) as Record<
    WriteLimitName,
    number
  >;
}

/** Why the write is over a rate limit, counted from earlier `write` events; undefined when not. */
export function limitedBy(
  write: Write,
  scope: LimitScope,
  limits: Readonly<Record<WriteLimitName, number>>,
  read: EventReader,
): string | undefined {
  const over = rules
    .filter((rule) => rule.applies(write))
    .find((rule) => countOf(rule, write, scope, read) >= limits[rule.name]);
  return over && `${over.name} limit of ${limits[over.name]} per ${over.per} reached`;
}

function countOf(rule: Rule, write: Write, scope: LimitScope, read: EventReader): number {
  const events = read({ ...rule.query(write, scope), kind: 'write', limit: counterRows });
  return events.filter(
    (event) =>
      event.kind === 'write' &&
      event.payload.kind === rule.kind &&
      counted(event, scope) &&
      rule.same(write, event.payload),
  ).length;
}

/** Applied writes count; a dry run's count only within its own run, which performed nothing. */
function counted(event: Extract<RunEvent, { kind: 'write' }>, { run }: LimitScope): boolean {
  const { outcome } = event.payload;
  return outcome === 'applied' || (outcome === 'dry-run' && event.run === run);
}
