import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../forge/forge.fixtures.ts';
import { describeOverride, readOverrides, readVerdictAnswers } from './overrides.ts';

describe('readOverrides', () => {
  it('asks about write access once per author of an override command', async () => {
    const forge = fakeForge({
      issueComments: vi.fn(async () => [
        { author: 'a', body: '/tolva accept x', createdAt: '2026-11-30T11:00:00Z' },
        { author: 'a', body: '/tolva accept y', createdAt: '2026-11-30T12:00:00Z' },
        { author: 'b', body: 'thanks', createdAt: '2026-11-30T12:00:00Z' },
      ]),
      commitDate: vi.fn(async () => '2026-11-30T10:00:00Z'),
      canWrite: vi.fn(async () => true),
    });
    const overrides = await readOverrides(forge, 5, 'h');
    expect(overrides.map((each) => each.fingerprint)).toEqual(['x', 'y']);
    expect(forge.canWrite).toHaveBeenCalledTimes(1);
    expect(forge.commitDate).toHaveBeenCalledWith('h');
  });
});

describe('readVerdictAnswers', () => {
  it('reports commands that did not count, and records them as run log events', async () => {
    const forge = fakeForge({
      issueComments: vi.fn(async () => [
        { author: 'a', body: '/tolva approve', createdAt: '2026-11-30T11:00:00Z' },
        { author: 'b', body: '/tolva accept', createdAt: '2026-11-30T11:00:00Z' },
      ]),
      commitDate: vi.fn(async () => '2026-11-30T10:00:00Z'),
      canWrite: vi.fn(async (author: string) => author === 'a'),
    });
    const { overrides, ignored, events } = await readVerdictAnswers(forge, 5, 'h');
    expect(overrides).toEqual([]);
    expect(ignored.map((each) => [each.by, each.because])).toEqual([
      ['a', 'not-an-option'],
      ['b', 'no-authority'],
    ]);
    expect(events).toMatchObject([
      {
        repo: 'o/r',
        kind: 'decision/answered',
        version: 'h',
        payload: { author: 'a', valid: false },
      },
      { kind: 'decision/answered', payload: { author: 'b', because: 'no-authority' } },
    ]);
  });
});

describe('describeOverride', () => {
  it.each([
    [{ action: 'accept' as const }, 'accepted all findings (by @o)'],
    [{ action: 'accept' as const, fingerprint: 'f' }, 'accepted `f` (by @o)'],
    [{ action: 'reject' as const }, 'rejected (by @o)'],
    [{ action: 'reject' as const, reason: 'no' }, 'rejected: no (by @o)'],
  ])('describes %j', (override, expected) => {
    expect(describeOverride({ head: 'h', by: 'o', ...override })).toBe(expected);
  });
});
