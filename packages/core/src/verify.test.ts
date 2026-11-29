import { describe, expect, it } from 'vitest';
import type { DiffReport } from './diff.ts';
import { decideVerify } from './verify.ts';

function quality(
  diff: 'new' | 'unchanged',
  status = 'ok',
  baseStatus: string | null = 'ok',
): DiffReport {
  const signal = {
    rule: 'r',
    module: 'm',
    severity: 'low',
    target: { kind: 'f', id: 'x' },
    location: null,
    message: '',
    value: {},
    fingerprint: 'f',
    fixable: 'none',
    diff,
  };
  const indicator = {
    id: 'r',
    summary: '',
    direction: 'down',
    unit: 'signals',
    value: 1,
    tolerance: 3,
    target: 0,
    best: 0,
    drawdown: 1,
    trend: null,
    status,
    base: 1,
    baseStatus,
    signals: [signal],
  };
  return {
    base: 'main',
    modules: [],
    resolved: [],
    aspects: [{ id: 'security', weight: 'normal', indicators: [indicator] }],
  } as unknown as DiffReport;
}

describe('decideVerify', () => {
  it('passes when CI passes and nothing new or breached appears', () => {
    const outcome = decideVerify({
      quality: quality('unchanged'),
      checks: [{ name: 'ci', conclusion: 'success' }],
      transition: [],
    });
    expect(outcome.verdict).toBe('pass');
  });

  it('waits for pending CI', () => {
    const outcome = decideVerify({
      quality: quality('unchanged'),
      checks: [{ name: 'ci', conclusion: 'pending' }],
      transition: [],
    });
    expect(outcome).toMatchObject({ verdict: 'pending', ci: { status: 'pending' } });
  });

  it('fails on failing CI, new signals, new breaches, or transition findings', () => {
    const failing = decideVerify({
      quality: quality('unchanged'),
      checks: [{ name: 'ci', conclusion: 'failure' }],
      transition: [],
    });
    expect(failing).toMatchObject({ verdict: 'fail', ci: { status: 'fail' } });
    expect(
      decideVerify({ quality: quality('new'), checks: [], transition: [] }).indicators,
    ).toMatchObject({ status: 'fail', newSignals: 1 });
    const breach = decideVerify({
      quality: quality('unchanged', 'breach'),
      checks: [],
      transition: [],
    });
    expect(breach.indicators.breaches).toEqual([{ id: 'r', from: 'ok', to: 'breach' }]);
    const finding = { check: 'diff-budget' as const, message: 'too big' };
    expect(
      decideVerify({ quality: quality('unchanged'), checks: [], transition: [finding] }).verdict,
    ).toBe('fail');
  });

  it('does not blame a change for a breach that already existed on the base', () => {
    const outcome = decideVerify({
      quality: quality('unchanged', 'breach', 'breach'),
      checks: [],
      transition: [],
    });
    expect(outcome.verdict).toBe('pass');
  });

  it('fails on confirmed medium or high review findings, not on low ones or review errors', () => {
    const base = { quality: quality('unchanged'), checks: [], transition: [] };
    const review = { status: 'ran' as const, reviewer: 'claude', refuter: 'codex', refuted: 1 };
    const finding = { path: 'a.ts', line: 3, title: 'off by one', reasoning: 'loop ends early' };
    const high = decideVerify({
      ...base,
      review: { ...review, findings: [{ ...finding, severity: 'high' }] },
    });
    expect(high).toMatchObject({ verdict: 'fail', review: { verdict: 'fail' } });
    const low = decideVerify({
      ...base,
      review: { ...review, findings: [{ ...finding, severity: 'low' }] },
    });
    expect(low).toMatchObject({ verdict: 'pass', review: { verdict: 'pass' } });
    const error = decideVerify({
      ...base,
      review: { ...review, status: 'error', findings: [], error: 'timed out' },
    });
    expect(error.verdict).toBe('pass');
  });
});
