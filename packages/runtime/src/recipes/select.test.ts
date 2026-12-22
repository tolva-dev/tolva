import type { Recipe } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { builtins } from '../builtins/index.ts';
import { recipeFor, recipeOf } from './select.ts';

const recipe = (id: string, workTypes: string[]): Recipe => ({
  id,
  summary: id,
  workTypes,
  steps: [],
});

describe('recipe selection', () => {
  it.each([
    ['feature-slice', 'implement'],
    ['signal-fix', 'improve-fix'],
    ['bug-fix', 'bugfix'],
    ['refactor', 'refactor'],
  ])('finds the built-in recipe of the work type %s', (workType, id) => {
    expect(recipeFor(builtins, workType).id).toBe(id);
  });

  it('finds a recipe by id and refuses an unknown one', () => {
    expect(recipeOf(builtins, 'bugfix').id).toBe('bugfix');
    expect(() => recipeOf(builtins, 'nope')).toThrow('no recipe nope is registered');
  });

  it.each([
    ['an unknown work type', { workTypes: [], recipes: [] }, 'no work type x is registered'],
    ['no recipe', { workTypes: [{ id: 'x', summary: 'x' }], recipes: [] }, 'no recipe does'],
    [
      'two recipes',
      { workTypes: [{ id: 'x', summary: 'x' }], recipes: [recipe('a', ['x']), recipe('b', ['x'])] },
      'has two recipes (a and b)',
    ],
  ])('refuses %s', (_name, registry, message) => {
    expect(() => recipeFor(registry, 'x')).toThrow(message);
  });
});
