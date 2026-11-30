import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { Origin } from '../flow/change.ts';
import {
  declaredChecks,
  runtimeMethodSchema,
  unselectedReason,
  type RuntimeMethodConfig,
} from './runtime-selection.ts';

const schema = runtimeMethodSchema(z.array(z.string()));

describe('unselectedReason', () => {
  it.each<[string, Origin, RuntimeMethodConfig<string> | undefined, boolean]>([
    ['improve by default', 'improve', ['a'], true],
    ['dependency by default', 'dependency', undefined, true],
    ['not human by default', 'human', ['a'], false],
    ['not build by default', 'build', { checks: ['a'] }, false],
    ['human when listed', 'human', { origins: ['human'], checks: ['a'] }, true],
    ['not improve when left out', 'improve', { origins: ['human'], checks: ['a'] }, false],
    ['nothing for no origins', 'improve', { origins: [], checks: ['a'] }, false],
  ])('runs %s', (_, origin, config, selected) => {
    expect(unselectedReason('smoke', origin, config) === undefined).toBe(selected);
  });

  it('says which origins the method runs for and how to add one', () => {
    expect(unselectedReason('differential', 'human', undefined)).toBe(
      'differential checks run for improve and dependency changes; add `human` to `verify.runtime.differential.origins` to run them here',
    );
  });
});

describe('declaredChecks', () => {
  it.each([
    ['nothing', undefined, []],
    ['a list', ['a'], ['a']],
    ['checks with origins', { origins: ['human' as const], checks: ['b'] }, ['b']],
  ])('reads %s', (_, config, expected) => {
    expect(declaredChecks(config)).toEqual(expected);
  });

  it('accepts both forms and refuses unknown origins', () => {
    expect(schema.safeParse(['a']).success).toBe(true);
    expect(schema.safeParse({ origins: ['build'], checks: ['a'] }).success).toBe(true);
    expect(schema.safeParse({ origins: ['bot'], checks: ['a'] }).success).toBe(false);
  });
});
