import { describe, expect, it } from 'vitest';
import { budgetFor } from './origin.ts';

describe('budgetFor', () => {
  it('limits only tolva and build changes by default', () => {
    expect(budgetFor('human')).toBeNull();
    expect(budgetFor('dependency')).toBeNull();
    expect(budgetFor('build')).toBe(1000);
    expect(budgetFor('improve')).toBe(300);
  });

  it('takes the repository configuration, where null removes the limit', () => {
    expect(budgetFor('human', { human: 800 })).toBe(800);
    expect(budgetFor('improve', { improve: null })).toBeNull();
    expect(budgetFor('build', { human: 800 })).toBe(1000);
  });
});
