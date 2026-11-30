import { describe, expect, it } from 'vitest';
import { matchesQuery, type EventReader } from '../events/query.ts';
import type { RunEvent } from '../events/run-event.ts';
import { writeEvent, type WriteOutcome } from '../writes/record.ts';
import type { Write } from '../writes/write.ts';
import { writeOf } from '../writes/writes.fixtures.ts';
import { limitedBy, writeLimitsOf, type WriteLimits } from './write-limits.ts';

const now = new Date('2026-11-30T12:00:00.000Z');
const scope = { repo: 'o/r', run: 'RUN', now };
const limits = writeLimitsOf();

interface Earlier {
  write: Write;
  outcome?: WriteOutcome;
  run?: string;
  at?: string;
  repo?: string;
}

function eventOf({
  write,
  outcome = 'applied',
  run = 'OLD',
  at = now.toISOString(),
  repo = 'o/r',
}: Earlier) {
  return { ...writeEvent(repo, { write, outcome }), id: 'i', run, at, v: 1 } as RunEvent;
}

function reader(earlier: Earlier[]): EventReader {
  const events = earlier.map(eventOf);
  return (query) => events.filter((event) => matchesQuery(event, query));
}

const issue = (role?: string) =>
  writeOf(
    'issue-create',
    { fingerprint: 'f', title: 't', body: 'b', labels: [], ...(role && { role }) },
    { subject: { kind: 'repository' }, expected: {} },
  );
const comment = (head = 'h1', command = 'stage:revise') =>
  writeOf('comment', { body: 'b', head }, { source: { command } });

describe('limitedBy', () => {
  it.each<[string, Write, Earlier[], string | undefined]>([
    ['a first issue of the run', issue(), [], undefined],
    [
      'a second issue in the same run',
      issue(),
      [{ write: issue(), run: 'RUN' }],
      'issue-create limit of 1 per run reached',
    ],
    ['an issue after one in an earlier run', issue(), [{ write: issue() }], undefined],
    [
      'an issue after a dry run in this run',
      issue(),
      [{ write: issue(), run: 'RUN', outcome: 'dry-run' }],
      'issue-create limit of 1 per run reached',
    ],
    [
      'an issue after a stale one in this run',
      issue(),
      [{ write: issue(), run: 'RUN', outcome: 'stale' }],
      undefined,
    ],
    [
      'a second decision issue the same day',
      issue('decision'),
      [{ write: issue('decision'), at: '2026-11-30T00:00:00.000Z' }],
      'decision-issue limit of 1 per repository per day reached',
    ],
    [
      'a decision issue after one yesterday',
      issue('decision'),
      [{ write: issue('decision'), at: '2026-11-29T23:59:59.000Z' }],
      undefined,
    ],
    [
      'a decision issue after a dry run of an earlier run',
      issue('decision'),
      [{ write: issue('decision'), outcome: 'dry-run' }],
      undefined,
    ],
    [
      'a decision issue after another repository’s',
      issue('decision'),
      [{ write: issue('decision'), repo: 'o/other' }],
      undefined,
    ],
    [
      'a decision issue after a ledger issue today',
      issue('decision'),
      [{ write: issue('ledger') }],
      undefined,
    ],
    [
      'the same comment on the same head',
      comment(),
      [{ write: comment() }],
      'comment limit of 1 per subject, head, and source reached',
    ],
    [
      'the same comment a week later',
      comment(),
      [{ write: comment(), at: '2026-11-23T00:00:00.000Z' }],
      'comment limit of 1 per subject, head, and source reached',
    ],
    ['the comment on a new head', comment('h2'), [{ write: comment() }], undefined],
    [
      'the comment from another source',
      comment('h1', 'stage:land'),
      [{ write: comment() }],
      undefined,
    ],
    [
      'the comment on another pull request',
      comment(),
      [{ write: { ...comment(), subject: { kind: 'pull', number: 6 } } }],
      undefined,
    ],
    [
      'a write without a limit',
      writeOf('label', { add: ['x'], remove: [] }),
      [{ write: writeOf('label', { add: ['x'], remove: [] }), run: 'RUN' }],
      undefined,
    ],
  ])('%s', (_, write, earlier, reason) => {
    expect(limitedBy(write, scope, limits, reader(earlier))).toBe(reason);
  });

  it('allows as many as the limit in force', () => {
    const earlier = [{ write: issue(), run: 'RUN' }];
    const two = writeLimitsOf({ 'issue-create': 2 });
    expect(limitedBy(issue(), scope, two, reader(earlier))).toBeUndefined();
  });
});

describe('writeLimitsOf', () => {
  it.each<[string, WriteLimits | undefined, WriteLimits | undefined, number]>([
    ['the default', undefined, undefined, 1],
    ['the owner raising the default', { comment: 3 }, undefined, 3],
    ['the repository lowering the owner', { comment: 3 }, { comment: 2 }, 2],
    ['the repository never raising it', { comment: 3 }, { comment: 5 }, 3],
    ['the repository lowering the default to none', undefined, { comment: 0 }, 0],
    ['the repository never raising the default', undefined, { comment: 4 }, 1],
  ])('%s', (_, owner, repo, comment) => {
    expect(writeLimitsOf(owner, repo).comment).toBe(comment);
  });
});
