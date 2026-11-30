import { describe, expect, it } from 'vitest';
import { fingerprint } from '../signals/fingerprint.ts';
import { reviewFindingFingerprint, transitionFingerprint } from './finding-fingerprints.ts';

describe('reviewFindingFingerprint', () => {
  it.each([
    ['Null  check\tmissing', 'null check missing'],
    [' Off by one ', 'off by one'],
    ['RACE\n condition', 'race condition'],
  ])('normalizes %j like %j', (title, normalized) => {
    expect(reviewFindingFingerprint('a.ts', title)).toBe(
      fingerprint('review/finding', 'a.ts', normalized),
    );
  });
});

describe('transitionFingerprint', () => {
  it.each([
    ['transition/over-budget', 'src/a.ts', ['src/a.ts']],
    ['transition/tests-reduced', undefined, []],
  ] as const)('namespaces %s by the finding kind', (kind, path, parts) => {
    expect(transitionFingerprint(kind, path)).toBe(fingerprint(kind, ...parts));
  });
});
