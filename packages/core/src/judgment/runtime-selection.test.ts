import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import type { Origin } from '../flow/change.ts';
import {
  declaredChecks,
  runtimeMethodSchema,
  unselectedReason,
  type RuntimeMethodConfig,
  type SelectionChange,
} from './runtime-selection.ts';

const schema = runtimeMethodSchema(z.array(z.string()));

describe('unselectedReason', () => {
  it.each<[string, Origin, RuntimeMethodConfig<string> | undefined, boolean]>([
    ['not human by default', 'human', ['a'], false],
    ['not build by default', 'build', { checks: ['a'] }, false],
    ['human when listed', 'human', { origins: ['human'], checks: ['a'] }, true],
    ['not improve when left out', 'improve', { origins: ['human'], checks: ['a'] }, false],
    ['nothing for no origins', 'improve', { origins: [], checks: ['a'] }, false],
    ['every improve change when listed', 'improve', { origins: ['improve'], checks: ['a'] }, true],
    [
      'every dependency change when listed',
      'dependency',
      { origins: ['dependency'], checks: ['a'] },
      true,
    ],
  ])('runs differential checks for %s', (_, origin, config, selected) => {
    expect(unselectedReason('differential', { origin }, config) === undefined).toBe(selected);
  });

  it.each<[string, SelectionChange, boolean]>([
    ['complexity fixes', { origin: 'improve', improveRule: 'complexity-long-function' }, true],
    ['duplicate code fixes', { origin: 'improve', improveRule: 'duplicates-block' }, true],
    ['long file fixes', { origin: 'improve', improveRule: 'metrics-long-files' }, true],
    ['not unused-code removals', { origin: 'improve', improveRule: 'unused-file' }, false],
    ['not configuration fixes', { origin: 'improve', improveRule: 'types-strict-off' }, false],
    ['not an unknown rule', { origin: 'improve' }, false],
    ['major updates', { origin: 'dependency', dependencyJump: 'major' }, true],
    ['not minor updates', { origin: 'dependency', dependencyJump: 'minor' }, false],
    ['not unread updates', { origin: 'dependency' }, false],
  ])('runs differential checks by default for %s', (_, change, selected) => {
    expect(unselectedReason('differential', change, ['a']) === undefined).toBe(selected);
  });

  it.each<[string, SelectionChange, RuntimeMethodConfig<string> | undefined, boolean]>([
    ['unused-code removals', { origin: 'improve', improveRule: 'unused-file' }, ['a'], true],
    ['the unused module', { origin: 'improve', improveRule: 'unused' }, ['a'], true],
    ['not refactorings', { origin: 'improve', improveRule: 'complexity-function' }, ['a'], false],
    ['not lookalike modules', { origin: 'improve', improveRule: 'unusedish-x' }, ['a'], false],
    ['not an unknown rule', { origin: 'improve' }, ['a'], false],
    ['dependency updates', { origin: 'dependency' }, ['a'], true],
    ['patch updates', { origin: 'dependency', dependencyJump: 'patch' }, ['a'], true],
    [
      'every improve change when listed',
      { origin: 'improve', improveRule: 'complexity-function' },
      { origins: ['improve'], checks: ['a'] },
      true,
    ],
  ])('runs smoke checks for %s', (_, change, config, selected) => {
    expect(unselectedReason('smoke', change, config) === undefined).toBe(selected);
  });

  it('says which origins the method runs for and how to add one', () => {
    expect(unselectedReason('differential', { origin: 'human' }, undefined)).toBe(
      'differential checks run for improve (complexity, duplicates, metrics, bench rules) and dependency (major updates) changes; add `human` to `verify.runtime.differential.origins` to run them here',
    );
  });

  it('says how to run differential checks for every dependency update', () => {
    const change = { origin: 'dependency' as const, dependencyJump: 'minor' as const };
    expect(unselectedReason('differential', change, ['a'])).toBe(
      'differential checks run for improve (complexity, duplicates, metrics, bench rules) and dependency (major updates) changes; add `dependency` to `verify.runtime.differential.origins` to run them for every dependency change',
    );
  });

  it('says how to run smoke checks for every improve change', () => {
    expect(unselectedReason('smoke', { origin: 'improve', improveRule: 'docs-x' }, ['a'])).toBe(
      'smoke checks run for improve (unused rules) and dependency changes; add `improve` to `verify.runtime.smoke.origins` to run them for every improve change',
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
