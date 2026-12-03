import { describe, expect, it } from 'vitest';
import { draft, items } from './build.fixtures.ts';
import { planFlaw, type PlanBounds } from './plan-checks.ts';
import type { PlanItem } from './plan-summary.ts';

const [first, second] = items as [PlanItem, PlanItem];
const bounds: PlanBounds = {
  caps: { 'feature-slice': 400, 'bug-fix': 100 },
  done: [],
  over: [],
};
const merged = { key: 'old', claims: [{ feature: 'order-export', claim: 'exports CSV' }] };

describe('planFlaw', () => {
  it.each<[string, PlanItem[], Partial<PlanBounds>, string | undefined]>([
    ['a plan that holds', items, {}, undefined],
    ['a key named twice', [first, { ...second, key: 'csv-writer' }], {}, 'twice'],
    ['a dependency on a later item', [...items].reverse(), {}, 'does not come before'],
    ['a dependency on itself', [{ ...first, dependsOn: ['csv-writer'] }, second], {}, 'a cycle'],
    [
      'a dependency outside the plan',
      [first, { ...second, dependsOn: ['x'] }],
      {},
      'not in the plan',
    ],
    [
      'a claim not in the spec',
      [{ ...first, featureClaims: [{ feature: 'order-export', claim: 'exports PDF' }] }, second],
      {},
      'not in the approved spec',
    ],
    ['a spec claim no item makes pass', [first], {}, '"cancels" belongs to no item'],
    [
      'a claim a merged item made pass',
      [{ ...second, dependsOn: [] }],
      { done: [merged] },
      undefined,
    ],
    ['an unknown work type', [{ ...first, workType: 'nope' }, second], {}, 'unknown work type'],
    [
      'no work type',
      [{ ...first, workType: undefined }, second] as PlanItem[],
      {},
      'unknown work type',
    ],
    ['a budget over the cap', [{ ...first, diffBudget: 401 }, second], {}, 'the most is 400'],
    [
      'a budget over its own work type’s cap',
      [{ ...first, workType: 'bug-fix', diffBudget: 101 }, second],
      {},
      'the most is 100',
    ],
    ['the key of an item over budget', items, { over: [{ key: 'csv-writer' }] }, 'earlier item'],
    [
      'the key of a merged item',
      items,
      { done: [{ ...merged, key: 'cancel-mail' }] },
      'earlier item',
    ],
  ])('%s', (_name, plan, bounded, flaw) => {
    const found = planFlaw(plan, draft, { ...bounds, ...bounded });
    if (flaw === undefined) expect(found).toBeUndefined();
    else expect(found).toContain(flaw);
  });
});
