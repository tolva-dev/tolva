import { describe, expect, it } from 'vitest';
import { fetchAllowed } from './local.ts';

describe('fetchAllowed', () => {
  it.each([
    [{}, false, false],
    [{ fetch: true }, false, true],
    [{ fetch: true }, true, false],
    [{ fetchInCi: true }, false, false],
    [{ fetchInCi: true }, true, true],
  ])('owner tools %o with --ci %s fetches: %s', (tools, ci, expected) => {
    const config = { repo: undefined, owner: { tools }, issues: [] };
    expect(fetchAllowed({ config, values: { ci } })).toBe(expected);
  });
});
