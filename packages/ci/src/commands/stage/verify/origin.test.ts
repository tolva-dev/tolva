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
  const repo = 'o/r';
  const own = (author: string, headRef: string) => ({ author, headRef, headRepo: repo });

  it('asks the registered update bots, then reads tolva branches', () => {
    expect(originOf(own('someone', 'snyk-fix-1'), [snyk], repo)).toBe('dependency');
    expect(originOf(own('tolva[bot]', 'tolva/improve/x'), [snyk], repo)).toBe('improve');
    expect(originOf(own('someone', 'tolva/build/x'), [snyk], repo)).toBe('build');
    expect(originOf(own('tolva[bot]', 'tolva/learn/improve'), [snyk], repo)).toBe('learn');
    expect(originOf(own('tolva[bot]', 'tolva/features/promote-x'), [snyk], repo)).toBe('build');
    expect(originOf(own('tolva[bot]', 'tolva/claim-cases-pr-4'), [snyk], repo)).toBe('build');
    expect(originOf(own('someone', 'feature'), [snyk], repo)).toBe('human');
  });

  it('gives no pull request the dependency origin without a bot that owns it', () => {
    expect(originOf(own('someone', 'snyk-fix-1'), [], repo)).toBe('human');
  });

  it('matches the repository regardless of case, as forges name it', () => {
    expect(originOf(own('someone', 'tolva/improve/x'), [], 'O/R')).toBe('improve');
  });

  it.each([
    ['tolva/improve/x', 'fork/r'],
    ['tolva/build/x', 'fork/r'],
    ['tolva/features/x', 'fork/r'],
    ['tolva/claim-cases-x', 'fork/r'],
    ['tolva/improve/x', ''],
    ['tolva/improve/x', undefined],
  ])("reads a spoofed %s from %s as a person's", (headRef, headRepo) => {
    const pull = { author: 'someone', headRef, ...(headRepo !== undefined && { headRepo }) };
    expect(originOf(pull, [], repo)).toBe('human');
  });

  it('still gives a bot-owned fork branch the dependency origin', () => {
    expect(originOf({ author: 'x', headRef: 'snyk-fix-1', headRepo: 'fork/r' }, [snyk], repo)).toBe(
      'dependency',
    );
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
