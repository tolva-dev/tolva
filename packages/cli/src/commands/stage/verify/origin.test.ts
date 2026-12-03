import { describe, expect, it } from 'vitest';
import { budgetFor, improveRuleOf, originOf } from './origin.ts';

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
  const snyk = {
    id: 'snyk',
    owns: (pull: { headRef: string }) => pull.headRef.startsWith('snyk-'),
  };

  it('asks the registered update bots, then reads tolva branches', () => {
    expect(originOf({ author: 'someone', headRef: 'snyk-fix-1' }, [snyk])).toBe('dependency');
    expect(originOf({ author: 'tolva[bot]', headRef: 'tolva/improve/x' }, [snyk])).toBe('improve');
    expect(originOf({ author: 'someone', headRef: 'tolva/build/x' }, [snyk])).toBe('build');
    const promote = { author: 'tolva[bot]', headRef: 'tolva/features/promote-x' };
    expect(originOf(promote, [snyk])).toBe('build');
    const cases = { author: 'tolva[bot]', headRef: 'tolva/claim-cases-pr-4' };
    expect(originOf(cases, [snyk])).toBe('build');
    expect(originOf({ author: 'someone', headRef: 'feature' }, [snyk])).toBe('human');
  });

  it('gives no pull request the dependency origin without a bot that owns it', () => {
    expect(originOf({ author: 'someone', headRef: 'snyk-fix-1' }, [])).toBe('human');
  });
});

describe('improveRuleOf', () => {
  it.each([
    ['improve', 'tolva/improve/unused-file', 'unused-file'],
    ['dependency', 'tolva/improve/unused-file', undefined],
    ['human', 'feature', undefined],
  ] as const)('reads the rule of a %s branch %s', (origin, headRef, expected) => {
    expect(improveRuleOf(origin, headRef)).toBe(expected);
  });
});
