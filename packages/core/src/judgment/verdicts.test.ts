import { describe, expect, it } from 'vitest';
import { effectOf, judge, type Finding } from './verdicts.ts';

const finding = (kind: string, overrides: Partial<Finding> = {}): Finding => ({
  check: kind.split('/')[0] ?? kind,
  kind,
  severity: 'medium',
  subject: 's',
  message: 'm',
  evidence: { path: 'src/a.ts', line: 1 },
  fingerprint: kind,
  ...overrides,
});
const context = { origin: 'human', areas: ['docs'] };

describe('effectOf', () => {
  it.each([
    ['ci/failed', 'block'],
    ['features/claim-broken', 'block'],
    ['indicators/breach', 'block'],
    ['coverage/patch-below', 'block'],
    ['transition/over-budget', 'decide'],
    ['transition/ignores-added', 'decide'],
    ['review/unavailable', 'decide'],
    ['signals/new', 'inform'],
    ['transition/tests-reduced', 'inform'],
    ['indicators/drawdown', 'inform'],
    ['plugin/anything', 'inform'],
  ])('defaults %s to %s', (kind, effect) => {
    expect(effectOf(finding(kind), [], context)).toBe(effect);
  });

  it('decides review findings by severity, and lets repository rules come first', () => {
    expect(effectOf(finding('review/finding', { severity: 'high' }), [], context)).toBe('decide');
    expect(effectOf(finding('review/finding', { severity: 'medium' }), [], context)).toBe('inform');
    const rules = [
      { match: { kind: 'signals/new', severity: 'high' as const }, effect: 'decide' as const },
      { match: { kind: 'review/finding', origin: ['improve', 'build'] }, effect: 'block' as const },
      { match: { kind: 'ci/failed', area: 'docs' }, effect: 'inform' as const },
    ];
    expect(effectOf(finding('signals/new', { severity: 'high' }), rules, context)).toBe('decide');
    expect(effectOf(finding('review/finding'), rules, { origin: 'improve', areas: [] })).toBe(
      'block',
    );
    expect(effectOf(finding('review/finding'), rules, context)).toBe('inform');
    expect(effectOf(finding('ci/failed'), rules, context)).toBe('inform');
  });
});

describe('judge', () => {
  const head = 'h1';

  it('fails on a block, needs a decision on a decide, and passes on information', () => {
    expect(
      judge([finding('ci/failed'), finding('transition/over-budget')], { context, head }).verdict,
    ).toBe('fail');
    expect(
      judge([finding('transition/over-budget'), finding('signals/new')], { context, head }).verdict,
    ).toBe('needs-decision');
    expect(
      judge([finding('signals/new'), finding('transition/tests-reduced')], { context, head })
        .verdict,
    ).toBe('pass');
    expect(judge([], { context, head, pending: true }).verdict).toBe('pending');
  });

  it('never blocks on a model finding without evidence', () => {
    const blockingRule = [{ match: { kind: 'review/finding' }, effect: 'block' as const }];
    const unevidenced = finding('review/finding', { evidence: {}, source: 'model' });
    expect(judge([finding('indicators/breach', { evidence: {} })], { context, head }).verdict).toBe(
      'fail',
    );
    const { verdict, findings } = judge([unevidenced], { context, head, rules: blockingRule });
    expect(verdict).toBe('needs-decision');
    expect(findings[0]).toMatchObject({ effect: 'decide', because: 'no evidence to block on' });
  });

  it('applies overrides for the same head only', () => {
    const blocked = [finding('ci/failed'), finding('coverage/patch-below')];
    const all = [{ head, action: 'accept' as const, by: 'owner' }];
    expect(judge(blocked, { context, head, overrides: all }).verdict).toBe('pass');
    expect(judge(blocked, { context, head: 'h2', overrides: all }).verdict).toBe('fail');
    const one = [{ head, action: 'accept' as const, fingerprint: 'ci/failed', by: 'owner' }];
    const partly = judge(blocked, { context, head, overrides: one });
    expect(partly.verdict).toBe('fail');
    expect(partly.findings[0]).toMatchObject({ effect: 'inform', because: 'accepted by owner' });
    expect(
      judge([], { context, head, overrides: [{ head, action: 'reject', by: 'owner' }] }).verdict,
    ).toBe('fail');
  });

  it('lowers a finding one step by an offset, before overrides, and never raises one', () => {
    const offsets = [{ match: { kind: 'indicators/breach' }, because: 'trade-off offset 1: x' }];
    const raise = [{ match: { kind: 'signals/new' }, effect: 'block' as const, because: 'y' }];
    const findings = [finding('indicators/breach'), finding('signals/new')];
    const judged = judge(findings, { context, head, offsets: [...offsets, ...raise] });
    expect(judged.findings.map((each) => each.effect)).toEqual(['decide', 'inform']);
    expect(judged.findings[0]?.because).toBe('block → decide by trade-off offset 1: x');
    expect(judged.verdict).toBe('needs-decision');
  });
});
