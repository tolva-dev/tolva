import { describe, expect, it } from 'vitest';
import { baseChanges, commentTriggers, parseCursor } from './feed.ts';
import type { Conditional } from './http.ts';

const reads = {
  defaultBranch: async () => 'main',
  path: (branch: string) => `/branches/${branch}`,
  sha: (body: unknown) => (body as { sha: string }).sha,
};

const answering =
  (sha: string | undefined): Conditional =>
  async <T>() =>
    (sha === undefined
      ? { changed: false }
      : { changed: true, etag: `"${sha}"`, body: { sha } as T }) as never;

describe('baseChanges', () => {
  it('takes the head without a trigger, then names a move, and keeps it when unchanged', async () => {
    const first = await baseChanges(answering('a'), undefined, reads);
    expect(first).toEqual({ state: { branch: 'main', sha: 'a', etag: '"a"' }, triggers: [] });
    const moved = await baseChanges(answering('b'), first.state, reads);
    expect(moved.triggers).toEqual([{ kind: 'base-moved', sha: 'b' }]);
    expect(await baseChanges(answering(undefined), moved.state, reads)).toEqual({
      state: moved.state,
      triggers: [],
    });
  });
});

describe('commentTriggers', () => {
  const state = { since: '2026-12-01T10:00:00Z', etag: '"e"' };

  it('names comments after since and moves since to the latest', () => {
    const seen = [
      { number: 1, body: 'old', at: '2026-12-01T09:00:00Z' },
      { number: 2, body: 'new', at: '2026-12-01T11:00:00Z' },
    ];
    expect(commentTriggers(state, seen, '"f"')).toEqual({
      state: { since: '2026-12-01T11:00:00Z', etag: undefined },
      triggers: [{ kind: 'comment', number: 2, body: 'new', at: '2026-12-01T11:00:00Z' }],
    });
  });

  it('keeps the ETag while nothing new arrived', () => {
    expect(commentTriggers(state, [], '"f"')).toEqual({
      state: { ...state, etag: '"f"' },
      triggers: [],
    });
  });
});

describe('parseCursor', () => {
  const isState = (value: Partial<{ a: number }>) => value.a !== undefined;

  it.each([
    [undefined, undefined],
    ['not json', undefined],
    ['{"b":1}', undefined],
    ['{"a":1}', { a: 1 }],
  ])('reads %s as %o', (cursor, expected) => {
    expect(parseCursor(cursor, isState)).toEqual(expected);
  });
});
