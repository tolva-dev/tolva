import { describe, expect, it } from 'vitest';
import { items, untyped } from './build.fixtures.ts';
import { planIn, planRevision, withPlan } from './plan-summary.ts';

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

  it('reads back a plan recorded before items had a work type and a diff budget', () => {
    const legacy = items.map(untyped);
    expect(planIn(withPlan('', legacy))).toEqual(legacy);
  });

  it('names a plan by its content, not by field order', () => {
    const reordered = items.map(({ key, title, body, ...rest }) => ({ ...rest, body, title, key }));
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
