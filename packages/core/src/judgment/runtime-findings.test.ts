import { describe, expect, it } from 'vitest';
import { runtimeFindings, type ClaimCheck } from './runtime-findings.ts';

const pass = { status: 'pass' } as const;
const fail = { status: 'fail', reason: 'exited with 1, expected 0' } as const;
const check = (overrides: Partial<ClaimCheck>): ClaimCheck => ({
  feature: 'order-cancel',
  status: 'invariant',
  claim: 'Cancelling works.',
  run: 'orders cancel 1',
  path: '.tolva/features/order-cancel.cases.yml',
  head: pass,
  ...overrides,
});
const kinds = (claims: ClaimCheck[]) =>
  runtimeFindings({ status: 'ran', claims, notes: [] }).map((finding) => finding.kind);

describe('runtimeFindings', () => {
  it.each([
    ['a passing invariant claim', [check({})], []],
    ['a failing invariant claim', [check({ head: fail })], ['features/claim-broken']],
    ['a goal claim that still fails', [check({ status: 'goal', head: fail, base: fail })], []],
    [
      'a goal claim that now passes',
      [check({ status: 'goal', head: pass, base: fail })],
      ['features/claim-progress'],
    ],
    [
      'a goal claim that no longer passes',
      [check({ status: 'goal', head: fail, base: pass })],
      ['features/claim-progress'],
    ],
  ])('reports %s', (_, claims, expected) => {
    expect(kinds(claims)).toEqual(expected);
  });

  it('points a broken claim at its cases file with the reason', () => {
    const [finding] = runtimeFindings({
      status: 'ran',
      claims: [check({ head: fail })],
      notes: [],
    });
    expect(finding).toMatchObject({
      severity: 'high',
      subject: 'order-cancel',
      evidence: { path: '.tolva/features/order-cancel.cases.yml' },
    });
    expect(finding?.message).toContain('exited with 1, expected 0');
  });

  it('reports nothing when runtime methods were skipped', () => {
    expect(runtimeFindings({ status: 'skipped', reason: 'r', claims: [], notes: [] })).toEqual([]);
    expect(runtimeFindings(undefined)).toEqual([]);
  });
});
