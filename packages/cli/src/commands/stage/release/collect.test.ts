import type { EventReader, RunEvent } from '@tolva/core';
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

describe('breakingPulls', () => {
  const pulls = [4, 9].map((number) => ({ number, title: '', url: '', body: '' }));
  const finding = (kind: string) =>
    ({ kind: 'finding', payload: { finding: { kind } } }) as unknown as RunEvent;
  const events: Record<string, RunEvent[]> = {
    'pull/4': [finding('api/removed')],
    'pull/9': [finding('review/finding')],
  };
  const read: EventReader = (query) => events[String(query.subject)] ?? [];

  it.each([
    [['api/removed'], [4]],
    [
      ['api/removed', 'review/finding'],
      [4, 9],
    ],
    [['license/changed'], []],
    [[], []],
  ])('finds the pulls with findings of %j', (kinds, breaking) => {
    expect(breakingPulls(read, 'o/r', pulls, kinds)).toEqual(breaking);
  });
});
