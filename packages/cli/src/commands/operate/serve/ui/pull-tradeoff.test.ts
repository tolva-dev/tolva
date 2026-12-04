import { describe, expect, it } from 'vitest';
import type { EventOf } from './pull-model.ts';
import { pullEvent, pullEvents, squashed } from './pull.fixtures.ts';
import { tradeoffSection } from './pull-tradeoff.ts';

const recorded = pullEvents.find((event) => event.kind === 'tradeoff/result');
const withPayload = (extra: object) =>
  pullEvent('tradeoff/result', {
    ...(recorded?.payload as object),
    ...extra,
  }) as EventOf<'tradeoff/result'>;
const sectionOf = (extra: object) => squashed(tradeoffSection(withPayload(extra)).html);
const requirement = (met: boolean | null) => ({
  workType: 'refactor',
  indicator: 'complexity/total',
  check: 'not worse',
  met,
  reason: 'held',
});

describe('tradeoffSection', () => {
  it.each([
    [true, 'pass'],
    [false, 'fail'],
    [null, 'unknown'],
  ])('tables a requirement met %s as %s', (met, shown) => {
    const page = sectionOf({ requirements: [requirement(met)] });
    expect(page).toContain('<h3>Requirements</h3>');
    expect(page).toContain('<code>complexity/total</code>');
    expect(page).toMatch(new RegExp(`<td>not worse</td><td><span[^>]*>${shown}</span></td>`));
  });

  it('shows no requirements table when the work type asked for none', () => {
    expect(sectionOf({ requirements: [] })).not.toContain('Requirements');
  });
});
