import { judgmentEvents, matchesQuery, type EventDraft, type RunEvent } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { breakingPulls, mergedPulls } from './collect.ts';

const closed = (number: number, mergeCommit?: string, headRef = `topic-${number}`) => ({
  number,
  headRef,
  headRepo: 'o/r',
  body: `body ${number}`,
  merged: mergeCommit !== undefined,
  closedAt: '2026-11-30T10:00:00Z',
  ...(mergeCommit && { mergeCommit }),
});

describe('mergedPulls', () => {
  it('lists the pull requests merged by the changes, by number, without the release branch', async () => {
    const forge = fakeForge({
      closedPullRequests: vi.fn(async () => [
        { ...closed(9, 'c9'), title: 'Nine' },
        closed(4, 'c4'),
        closed(5),
        closed(6, 'other'),
        closed(7, 'c7', 'tolva/release/next'),
      ]),
    });
    expect(await mergedPulls(forge, ['c4', 'c7', 'c9'])).toEqual([
      { number: 4, title: '#4', url: 'https://github.com/o/r/pull/4', body: 'body 4' },
      { number: 9, title: 'Nine', url: 'https://github.com/o/r/pull/9', body: 'body 9' },
    ]);
  });
});

const repo = 'o/r';
const breaking = {
  ...{ check: 'api', kind: 'api/breaking-change', severity: 'medium' as const },
  ...{ subject: 'src/a.ts#f', message: 'removed', fingerprint: 'fp' },
  effect: 'decide' as const,
};

/** Verify's events on pull 7 at `head`, with a breaking finding or none. */
function verified(head: string, findings: (typeof breaking)[]): EventDraft[] {
  const scope = { repo, pull: 7, head, status: 'tolva/verify' };
  return judgmentEvents(scope, findings.length > 0 ? 'needs-decision' : 'pass', findings);
}

/** Reads the log newest first, as the run log does. */
function readerOf(log: EventDraft[]) {
  return (query: Parameters<typeof matchesQuery>[1]) =>
    (log as RunEvent[]).filter((event) => matchesQuery(event, query)).toReversed();
}

const pulls = [{ number: 7, title: 't', url: 'u', body: '' }];

describe('breakingPulls', () => {
  it.each([
    ['the last head has the finding', [...verified('h1', []), ...verified('h2', [breaking])], [7]],
    ['only an older head had it', [...verified('h1', [breaking]), ...verified('h2', [])], []],
    ['nothing was verified', [], []],
  ])('%s', (_, log, expected) => {
    expect(breakingPulls(readerOf(log), repo, pulls, ['api/breaking-change'])).toEqual(expected);
  });

  it('reads nothing when no kind is breaking', () => {
    expect(breakingPulls(readerOf(verified('h', [breaking])), repo, pulls, [])).toEqual([]);
  });
});
