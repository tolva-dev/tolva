import { describe, expect, it } from 'vitest';
import { draft, items } from './build.fixtures.ts';
import { planIn, planRevision, withPlan, type PlanItem } from './plan-summary.ts';
import { planFlaw } from './plan-verdict.ts';

describe('withPlan and planIn', () => {
  it('reads back the plan it wrote, with or without issue numbers', () => {
    const summary = withPlan('**Decisions made**\n\n- CSV first', items);
    expect(summary).toMatch(/^\*\*Decisions made\*\*\n\n- CSV first\n\n\*\*Plan\*\* · revision/);
    expect(planIn(summary)).toEqual(items);
    const linked = withPlan(summary, items, new Map([['csv-writer', 12]]));
    expect(linked).toContain('- [ ] `csv-writer`: Add a CSV writer · #12');
    expect(linked).toContain('  - Depends on: `csv-writer`');
    expect(linked.match(/\*\*Plan\*\*/g)).toHaveLength(1);
    expect(planIn(linked)).toEqual(items);
  });

  it('names a plan by its content, not by field order', () => {
    const reordered = items.map(({ dependsOn, featureClaims, body, title, key }) => ({
      dependsOn,
      featureClaims,
      body,
      title,
      key,
    }));
    expect(planRevision(reordered)).toBe(planRevision(items));
    expect(planRevision(items.slice(1))).not.toBe(planRevision(items));
  });

  it.each([
    ['no plan section', '**Decisions made**'],
    ['an empty plan', '**Plan** · revision `ab12`\n\n'],
    ['a line it does not know', '**Plan** · revision `ab12`\n\n- [ ] `a`: A\nsomething else'],
  ])('reads %s as none', (_name, summary) => {
    expect(planIn(summary)).toBeUndefined();
  });
});

const [first, second] = items as [PlanItem, PlanItem];

describe('planFlaw', () => {
  it.each<[string, PlanItem[], string | undefined]>([
    ['a plan that holds', items, undefined],
    ['a key named twice', [first, { ...second, key: 'csv-writer' }], 'twice'],
    ['a dependency on a later item', [...items].reverse(), 'does not come before'],
    [
      'a claim not in the spec',
      [{ ...first, featureClaims: [{ feature: 'order-export', claim: 'exports PDF' }] }],
      'not in the approved spec',
    ],
  ])('%s', (_name, plan, flaw) => {
    const found = planFlaw(plan, draft);
    if (flaw === undefined) expect(found).toBeUndefined();
    else expect(found).toContain(flaw);
  });
});
