import { describe, expect, it } from 'vitest';
import type { UpdateType } from './land-policy.ts';
import { largestJump, versionJump } from './version-jump.ts';

describe('versionJump', () => {
  it.each<[string, string, UpdateType]>([
    ['1.2.3', '2.0.0', 'major'],
    ['1.2.3', '1.3.0', 'minor'],
    ['1.2.3', '1.2.4', 'patch'],
    ['0.3.1', '0.4.0', 'major'],
    ['0.3.1', '0.3.2', 'patch'],
    ['v4', 'v5', 'major'],
    ['22-alpine', '22.1-alpine', 'minor'],
    ['1.2.3', '1.2.3-rc.1', 'unknown'],
    ['latest', '1.0.0', 'unknown'],
    ['abc1234', 'def5678', 'unknown'],
  ])('reads %s to %s as %s', (from, to, expected) => {
    expect(versionJump(from, to)).toBe(expected);
  });
});

describe('largestJump', () => {
  it.each<[UpdateType[], UpdateType | undefined]>([
    [[], undefined],
    [['patch', 'major', 'minor'], 'major'],
    [['unknown', 'patch'], 'patch'],
    [['unknown'], 'unknown'],
  ])('picks the largest of %j', (jumps, expected) => {
    expect(largestJump(jumps)).toBe(expected);
  });
});
