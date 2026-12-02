import { describe, expect, it } from 'vitest';
import type { Config } from '../config/config.ts';
import { configuresTypes, recipeSettings, withWorkType } from './settings.ts';

const config = (fields: Partial<Config>): { config: Config } => ({
  config: { repo: undefined, owner: undefined, issues: [], ...fields },
});

describe('recipeSettings', () => {
  it('is empty for a work type neither config names', () => {
    expect(recipeSettings(config({}), 'bug-fix')).toEqual({
      workType: 'bug-fix',
      agents: {},
      attempts: {},
      budget: {},
    });
  });

  it.each([
    ['the repository alone', { calls: 4 }, undefined, { calls: 4 }],
    ['the owner alone', undefined, { costUsd: 2 }, { costUsd: 2 }],
    [
      'the lower of the two',
      { calls: 4, costUsd: 5 },
      { calls: 9, costUsd: 2 },
      { calls: 4, costUsd: 2 },
    ],
  ])('takes the budget from %s', (_, repo, owner, expected) => {
    const settings = recipeSettings(
      config({
        repo: { recipes: { refactor: { budget: repo } } },
        owner: { recipes: { refactor: { budget: owner } } },
      }),
      'refactor',
    );
    expect(settings.budget).toEqual(expected);
  });

  it('lets the owner lower the diff limit but not raise it', () => {
    const at = (repo: number, owner: number) =>
      recipeSettings(
        config({
          repo: { recipes: { refactor: { diffLines: repo } } },
          owner: { recipes: { refactor: { diffLines: owner } } },
        }),
        'refactor',
      ).diffLines;
    expect([at(200, 100), at(200, 500)]).toEqual([100, 200]);
  });

  it('prefers the owner agent and attempts per kind and normalizes strategies', () => {
    const settings = recipeSettings(
      config({
        repo: {
          recipes: {
            'bug-fix': {
              agents: { 'reproduce-bug': { agent: 'codex' }, 'implement-plan': { agent: 'codex' } },
              attempts: { review: { retry: 2 }, 'implement-plan': { bestOf: 3 } },
            },
          },
        },
        owner: {
          recipes: {
            'bug-fix': {
              agents: { 'implement-plan': { agent: 'claude', model: 'opus' } },
              attempts: { review: { panel: ['claude', { agent: 'codex', model: 'o4' }] } },
            },
          },
        },
      }),
      'bug-fix',
    );
    expect(settings.agents).toEqual({
      'reproduce-bug': { agent: 'codex' },
      'implement-plan': { agent: 'claude', model: 'opus' },
    });
    expect(settings.attempts).toEqual({
      review: {
        strategy: 'panel',
        members: [{ agent: 'claude' }, { agent: 'codex', model: 'o4' }],
      },
      'implement-plan': { strategy: 'bestOf', n: 3 },
    });
  });

  it('builds the work-type layer from the base branch file, then the owner text', () => {
    const settings = recipeSettings(
      config({
        repo: { recipes: { 'bug-fix': { guidance: '.tolva/recipes/bug.md' } } },
        repoGuidance: { kinds: {}, workTypes: { 'bug-fix': 'Reproduce first.' } },
        owner: { recipes: { 'bug-fix': { guidance: ' Keep it small. ' } } },
      }),
      'bug-fix',
    );
    expect(settings.guidance).toBe(
      'For bug-fix work (.tolva/recipes/bug.md):\nReproduce first.\n\nKeep it small.',
    );
  });

  it('ignores a guidance path whose file was not read from the base branch', () => {
    const repo = { recipes: { 'bug-fix': { guidance: '.tolva/recipes/bug.md' } } };
    expect(recipeSettings(config({ repo }), 'bug-fix').guidance).toBeUndefined();
  });
});

describe('withWorkType', () => {
  const task = { kind: 'implement-plan' } as never;

  it('adds the guidance as the work-type layer, keeping what the task has', () => {
    const settings = { ...recipeSettings(config({}), 'x'), guidance: 'g' };
    expect(withWorkType(task, settings)).toEqual({
      ...(task as object),
      guidance: { workType: 'g' },
    });
    const guided = { kind: 'implement-plan', guidance: { workType: 'own' } } as never;
    expect(withWorkType(guided, settings)).toEqual(guided);
  });

  it('leaves the task alone without guidance', () => {
    expect(withWorkType(task, recipeSettings(config({}), 'x'))).toBe(task);
  });
});

describe('configuresTypes', () => {
  it.each<[string, Partial<Config>, boolean]>([
    ['no config', {}, false],
    ['an empty recipes section', { repo: { recipes: {} } } as Partial<Config>, false],
    ['a repository entry', { repo: { recipes: { refactor: {} } } } as Partial<Config>, true],
    ['an owner entry', { owner: { recipes: { 'bug-fix': {} } } } as Partial<Config>, true],
  ])('%s: %s', (_, fields, expected) => {
    expect(configuresTypes(config(fields).config)).toBe(expected);
  });
});
