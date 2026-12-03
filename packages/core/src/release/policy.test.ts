import { describe, expect, it } from 'vitest';
import { breakingKinds } from './policy.ts';

describe('breakingKinds', () => {
  it('makes a release major on a breaking API change unless the policy says otherwise', () => {
    expect(breakingKinds({})).toEqual(['api/breaking-change']);
    expect(breakingKinds({ breaking: ['compat/breaking'] })).toEqual(['compat/breaking']);
    expect(breakingKinds({ breaking: [] })).toEqual([]);
  });
});
