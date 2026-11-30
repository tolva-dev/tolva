import { describe, expect, it } from 'vitest';
import type { CheckReport } from '../signals/check.ts';
import type { Signal } from '../signals/signal.ts';
import { indicatorEvents, snapshotEvent, snapshotOf } from './quality-events.ts';
import { parseRunEvent } from './run-event.ts';

const signal = (rule: string, fingerprint: string): Signal => ({
  rule,
  module: 'm',
  severity: 'low',
  target: { kind: 'file', id: 'a' },
  location: null,
  message: 'msg',
  value: {},
  fingerprint,
  fixable: 'none',
});

const indicator = (signals: Signal[], base?: object) => ({
  id: 'r1',
  summary: 'r1',
  direction: 'down' as const,
  unit: 'signals',
  value: signals.length,
  tolerance: 0,
  target: 0,
  best: 0,
  drawdown: 0,
  trend: null,
  status: 'ok' as const,
  signals,
  ...base,
});

const report = (signals: Signal[], base?: object): CheckReport =>
  ({
    aspects: [{ id: 'security', weight: 'normal', indicators: [indicator(signals, base)] }],
    modules: [],
  }) as CheckReport;

const scope = { repo: 'o/r', subject: { kind: 'repository' as const }, version: 'c1' };

describe('snapshotOf', () => {
  it('digests the fingerprints regardless of order and counts them per rule', () => {
    const a = snapshotOf([signal('r1', 'x'), signal('r2', 'y'), signal('r1', 'z')]);
    const b = snapshotOf([signal('r1', 'z'), signal('r1', 'x'), signal('r2', 'y')]);
    expect(a.digest).toBe(b.digest);
    expect(a.counts).toEqual({ r1: 2, r2: 1 });
    expect(a.signals.map((each) => each.fingerprint)).toEqual(['x', 'z', 'y']);
    expect(snapshotOf([signal('r1', 'x')]).digest).not.toBe(a.digest);
  });
});

describe('snapshotEvent', () => {
  it('carries the set only when the digest changed', () => {
    const measured = report([signal('r1', 'x')]);
    const first = snapshotEvent(scope, measured, undefined);
    expect(first.payload).toMatchObject({ counts: { r1: 1 }, signals: [{ fingerprint: 'x' }] });
    const { digest } = first.payload as { digest: string };
    expect(snapshotEvent(scope, measured, digest).payload).toEqual({ digest, counts: { r1: 1 } });
  });

  it('is a valid event', () => {
    const draft = snapshotEvent(scope, report([signal('r1', 'x')]), undefined);
    const stamp = { id: 'i', run: 'r', at: '2026-11-30T00:00:00.000Z', v: 1 };
    expect(() => parseRunEvent({ ...draft, ...stamp })).not.toThrow();
  });
});

describe('indicatorEvents', () => {
  it('gives one value per indicator, with the base when the report is a diff', () => {
    expect(indicatorEvents(scope, report([signal('r1', 'x')])).map((e) => e.payload)).toEqual([
      { indicator: 'r1', value: 1, status: 'ok', baseStatus: null },
    ]);
    const diff = report([], { base: 2, baseStatus: 'breach' });
    expect(indicatorEvents(scope, diff)[0]?.payload).toEqual({
      indicator: 'r1',
      value: 0,
      status: 'ok',
      base: 2,
      baseStatus: 'breach',
    });
  });
});
