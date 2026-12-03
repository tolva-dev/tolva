import { describe, expect, it } from 'vitest';
import type { DiffReport } from '../signals/diff.ts';
import { decideVerify, type ReviewOutcome } from './verify.ts';

function quality(
  diff: 'new' | 'unchanged',
  status = 'ok',
  baseStatus: string | null = 'ok',
  rule = 'r',
): DiffReport {
  const signal = {
    rule,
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

  it('asks for a decision on a new benchmark regression', () => {
    const outcome = decideVerify({
      quality: quality('new', 'ok', 'ok', 'bench/regression'),
      checks: [],
      transition: [],
    });
    expect(outcome.verdict).toBe('needs-decision');
    expect(outcome.findings).toMatchObject([
      { check: 'bench', kind: 'bench/regression', effect: 'decide' },
    ]);
  });

  it('waits for pending CI', () => {
    const outcome = decideVerify({
      quality: quality('unchanged'),
      checks: [{ name: 'ci', conclusion: 'pending' }],
      transition: [],
    });
    expect(outcome).toMatchObject({ verdict: 'pending', ci: { status: 'pending' } });
  });

  it('fails on failing CI and new breaches; new signals and reduced tests only inform', () => {
    const failing = decideVerify({
      quality: quality('unchanged'),
      checks: [{ name: 'ci', conclusion: 'failure' }],
      transition: [],
    });
    expect(failing).toMatchObject({ verdict: 'fail', ci: { status: 'fail' } });
    const signal = decideVerify({ quality: quality('new'), checks: [], transition: [] });
    expect(signal).toMatchObject({ verdict: 'pass', indicators: { newSignals: 1 } });
    expect(signal.findings).toMatchObject([{ kind: 'signals/new', effect: 'inform' }]);
    const breach = decideVerify({
      quality: quality('unchanged', 'breach'),
      checks: [],
      transition: [],
    });
    expect(breach.indicators.breaches).toEqual([{ id: 'r', from: 'ok', to: 'breach' }]);
    expect(breach.verdict).toBe('fail');
    const reduced = {
      check: 'test-tampering' as const,
      message: '2 assertion(s) removed',
      path: 'a.test.ts',
    };
    expect(
      decideVerify({ quality: quality('unchanged'), checks: [], transition: [reduced] }).verdict,
    ).toBe('pass');
    const budget = { check: 'diff-budget' as const, message: 'too big' };
    expect(
      decideVerify({ quality: quality('unchanged'), checks: [], transition: [budget] }).verdict,
    ).toBe('needs-decision');
    const ignores = {
      check: 'ignores-added' as const,
      message: 'adds osv-scanner ignores: `IgnoredVulns: id = "GHSA-1"`',
      path: 'osv-scanner.toml',
    };
    const ignored = decideVerify({
      quality: quality('unchanged'),
      checks: [],
      transition: [ignores],
    });
    expect(ignored.verdict).toBe('needs-decision');
    expect(ignored.findings[0]).toMatchObject({
      kind: 'transition/ignores-added',
      effect: 'decide',
      evidence: { path: 'osv-scanner.toml' },
    });
  });

  it('applies repository effect rules and overrides for the head', () => {
    const verdicts = { context: { origin: 'improve', areas: [] }, head: 'h1' };
    const rules = [{ match: { kind: 'signals/new' }, effect: 'block' as const }];
    const input = { quality: quality('new'), checks: [], transition: [] };
    expect(decideVerify({ ...input, verdicts: { ...verdicts, rules } }).verdict).toBe('fail');
    const overrides = [{ head: 'h1', action: 'accept' as const, by: 'owner' }];
    expect(decideVerify({ ...input, verdicts: { ...verdicts, rules, overrides } }).verdict).toBe(
      'pass',
    );
  });

  it('does not blame a change for a breach that already existed on the base', () => {
    const outcome = decideVerify({
      quality: quality('unchanged', 'breach', 'breach'),
      checks: [],
      transition: [],
    });
    expect(outcome.verdict).toBe('pass');
  });

  it('asks for a decision on high review findings and on review errors, and passes the rest', () => {
    const base = { quality: quality('unchanged'), checks: [], transition: [] };
    const review = { status: 'ran' as const, reviewer: 'claude', refuter: 'codex', refuted: 1 };
    const finding = { path: 'a.ts', line: 3, title: 'off by one', reasoning: 'loop ends early' };
    const verdictFor = (severity: 'low' | 'medium' | 'high') =>
      decideVerify({ ...base, review: { ...review, findings: [{ ...finding, severity }] } })
        .verdict;
    expect([verdictFor('high'), verdictFor('medium'), verdictFor('low')]).toEqual([
      'needs-decision',
      'pass',
      'pass',
    ]);
    const error = decideVerify({
      ...base,
      review: { ...review, status: 'error', findings: [], error: 'timed out' },
    });
    expect(error.verdict).toBe('needs-decision');
  });

  it('asks a person about a finding a panel disputed, where a confirmed one would block', () => {
    const base = { quality: quality('unchanged'), checks: [], transition: [] };
    const review = { status: 'ran' as const, reviewer: 'claude', refuter: 'codex', refuted: 0 };
    const finding = { path: 'a.ts', title: 'race', reasoning: 'r', severity: 'high' as const };
    const rules = [{ match: { kind: 'review/finding' }, effect: 'block' as const }];
    const verdicts = { rules, context: { origin: 'human', areas: [] }, head: 'h' };
    const verdictOf = (split: Partial<ReviewOutcome>) =>
      decideVerify({ ...base, review: { ...review, findings: [], ...split }, verdicts }).verdict;
    expect(verdictOf({ findings: [finding] })).toBe('fail');
    expect(verdictOf({ disputed: [finding] })).toBe('needs-decision');
  });
});

describe('verify findings', () => {
  const base = { quality: quality('unchanged'), checks: [], transition: [] };

  it('turns lost invariant evidence and owner-only feature changes into findings', () => {
    const lost = decideVerify({
      ...base,
      features: {
        status: 'fail',
        changes: [],
        lostEvidence: [{ feature: 'add', path: 'a.test.ts', removed: 1 }],
        needsOwner: false,
        gated: false,
      },
    });
    expect(lost.findings).toMatchObject([{ kind: 'features/evidence-lost', effect: 'block' }]);
    expect(lost.verdict).toBe('fail');
    const owner = decideVerify({
      ...base,
      features: {
        status: 'decide',
        changes: [{ id: 'new', kind: 'added', to: 'goal' }],
        lostEvidence: [],
        needsOwner: true,
        gated: true,
      },
    });
    expect(owner).toMatchObject({
      verdict: 'needs-decision',
      findings: [{ kind: 'features/change-needs-owner', message: 'Feature `new`: added as goal' }],
    });
  });

  it('blocks on patch coverage below the threshold, pointing at the uncovered lines', () => {
    const outcome = decideVerify({
      ...base,
      patchCoverage: {
        status: 'fail',
        percent: 50,
        covered: 1,
        total: 2,
        threshold: 80,
        uncovered: [{ path: 'a.ts', lines: [2] }],
      },
    });
    expect(outcome.findings).toMatchObject([
      { kind: 'coverage/patch-below', effect: 'block', evidence: { path: 'a.ts', line: 2 } },
    ]);
  });
});
