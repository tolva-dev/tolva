import { describe, expect, it } from 'vitest';
import { budgetFor, originOf } from './origin.ts';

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

describe('originOf', () => {
  it('asks the built-in update bots, then reads tolva branches', () => {
    expect(originOf({ author: 'dependabot[bot]', headRef: 'dependabot/npm/x' })).toBe('dependency');
    expect(originOf({ author: 'renovate[bot]', headRef: 'renovate/x' })).toBe('dependency');
    expect(originOf({ author: 'tolva[bot]', headRef: 'tolva/improve/x' })).toBe('improve');
    expect(originOf({ author: 'someone', headRef: 'tolva/build/x' })).toBe('build');
    expect(originOf({ author: 'someone', headRef: 'feature' })).toBe('human');
  });

  it('gives the dependency origin to any registered bot', () => {
    const snyk = {
      id: 'snyk',
      owns: (pull: { headRef: string }) => pull.headRef.startsWith('snyk-'),
    };
    expect(originOf({ author: 'someone', headRef: 'snyk-fix-1' }, [snyk])).toBe('dependency');
    expect(originOf({ author: 'dependabot[bot]', headRef: 'x' }, [snyk])).toBe('human');
  });
});
