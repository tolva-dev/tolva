import { describe, expect, it } from 'vitest';
import { areasOf, decideLand, updateTypeOf } from './land-policy.ts';

const facts = {
  origin: 'dependency' as const,
  update: 'minor' as const,
  author: 'dependabot[bot]',
  labels: ['deps'],
  areas: [] as string[],
};

describe('decideLand', () => {
  it('never merges without a matching rule', () => {
    expect(decideLand([], facts)).toEqual({ action: 'comment', rule: null });
  });

  it('uses the first rule whose every key matches', () => {
    const rules = [
      { match: { origin: 'dependency', update: 'major' }, action: 'comment' as const },
      { match: { origin: 'dependency', update: ['patch', 'minor'] }, action: 'merge' as const },
    ];
    expect(decideLand(rules, facts)).toEqual({ action: 'merge', rule: 1 });
    expect(decideLand(rules, { ...facts, update: 'major' })).toEqual({
      action: 'comment',
      rule: 0,
    });
    expect(decideLand([{ match: { label: 'automerge' }, action: 'merge' }], facts).rule).toBeNull();
    expect(
      decideLand(
        [{ match: { label: ['deps'], author: 'dependabot[bot]' }, action: 'merge' }],
        facts,
      ).action,
    ).toBe('merge');
  });
});

describe('updateTypeOf', () => {
  it.each([
    ['Bump vite from 7.4.1 to 7.4.2', 'patch'],
    ['chore(deps): bump vitest from 5.1.1 to 5.2.0 in /web', 'minor'],
    ['Bump actions/checkout from v6.0.1 to v7.0.0', 'major'],
    ['Bump the npm group with 3 updates', 'unknown'],
    ['Bump x from 9.9.9' + '0'.repeat(50_000), 'unknown'],
    ['Bump x from latest to 1.0.0', 'unknown'],
  ])('%s is %s', (title, type) => {
    expect(updateTypeOf(title)).toBe(type);
  });
});

describe('areasOf', () => {
  const areas = { docs: ['docs/**', '**/*.md'], web: ['packages/web/**'] };

  it('lists areas that cover every changed file', () => {
    expect(areasOf(['docs/a.md', 'README.md'], areas)).toEqual(['docs']);
    expect(areasOf(['docs/a.md', 'packages/web/x.ts'], areas)).toEqual([]);
    expect(areasOf(['packages/web/README.md'], areas)).toEqual(['docs', 'web']);
    expect(areasOf([], areas)).toEqual([]);
  });

  it('lets land rules match on areas', () => {
    const rule = { match: { origin: 'human', area: 'docs' }, action: 'merge' as const };
    expect(decideLand([rule], { ...facts, origin: 'human', areas: ['docs'] }).action).toBe('merge');
    expect(decideLand([rule], { ...facts, origin: 'human', areas: [] }).action).toBe('comment');
  });
});
