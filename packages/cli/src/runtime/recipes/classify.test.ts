import type { Recipe, WorkType } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { builtins } from '../builtins/index.ts';
import {
  classifyWork,
  doableTypes,
  typeSettings,
  type ClassifyInput,
  type JudgedType,
} from './classify.ts';

const buildable = (recipe: Recipe) =>
  recipe.steps.every((step) => step.type !== 'agent' || step.taskKind !== 'fix-signals');
const doable = doableTypes(builtins, buildable);
const text = { title: 'Crash on save', body: 'It crashes.' };
const input = (fields: Partial<ClassifyInput> = {}): ClassifyInput => ({
  profile: { origin: 'build', labels: [], files: [] },
  fallback: 'feature-slice',
  ...fields,
});

describe('doableTypes', () => {
  it('leaves out work types whose recipe the caller cannot bind', () => {
    expect(doable.map(({ workType }) => workType.id)).not.toContain('signal-fix');
    expect(doable.find(({ workType }) => workType.id === 'bug-fix')?.recipe.id).toBe('bugfix');
  });
});

describe('classifyWork', () => {
  const judge = vi.fn<(candidates: readonly WorkType[]) => Promise<JudgedType>>(async () => ({
    workType: 'bug-fix',
    reason: 'it reports a crash',
  }));

  it.each<[string, Partial<ClassifyInput>, object]>([
    [
      'a person’s answer first',
      { override: { workType: 'refactor', by: 'owner' }, planned: 'bug-fix' },
      { workType: 'refactor', source: 'override' },
    ],
    [
      'an answer naming a type the caller cannot do is passed over',
      { override: { workType: 'signal-fix', by: 'owner' } },
      { workType: 'feature-slice', source: 'default' },
    ],
    [
      'a rule over the plan',
      { profile: { origin: 'build', labels: ['bug'], files: [] }, planned: 'refactor' },
      { workType: 'bug-fix', source: 'rule', reason: 'rule bug-label' },
    ],
    ['the plan’s type', { planned: 'refactor' }, { workType: 'refactor', source: 'plan' }],
    ['the fallback without text', { judge }, { workType: 'feature-slice', source: 'default' }],
    [
      'a judgment call for free text',
      { profile: { origin: 'build', labels: [], files: [], text }, judge },
      { workType: 'bug-fix', source: 'judgment', reason: 'it reports a crash' },
    ],
  ])('takes %s', async (_name, fields, expected) => {
    expect(await classifyWork(doable, input(fields))).toMatchObject(expected);
  });

  it('keeps the fallback when the judgment names no candidate', async () => {
    const stray = vi.fn(async () => ({ workType: 'signal-fix', reason: 'r' }));
    const profile = { origin: 'build', labels: [], files: [], text };
    expect(await classifyWork(doable, input({ profile, judge: stray }))).toMatchObject({
      source: 'default',
    });
  });

  it('asks the judgment only among the types ambiguous rules named', async () => {
    const profile = { origin: 'build', labels: ['bug', 'refactor'], files: [], text };
    await classifyWork(doable, input({ profile, judge }));
    expect(judge.mock.calls.at(-1)?.[0].map(({ id }) => id)).toEqual(['bug-fix', 'refactor']);
  });
});

describe('typeSettings', () => {
  const ctx = { config: {} } as never;
  it('puts the work type’s own guidance first', () => {
    const settings = typeSettings(ctx, { id: 'bug-fix', summary: '', guidance: 'Find the cause.' });
    expect(settings).toMatchObject({ workType: 'bug-fix', guidance: 'Find the cause.' });
  });

  it('adds none for a work type without guidance', () => {
    expect(typeSettings(ctx, { id: 'feature-slice', summary: '' })).not.toHaveProperty('guidance');
  });
});
