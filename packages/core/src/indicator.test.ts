import { describe, expect, it } from 'vitest';
import { countTolerance, evaluateIndicator } from './indicator.ts';

describe('evaluateIndicator', () => {
  it('is ok at the high-water mark without history', () => {
    const result = evaluateIndicator({ value: 4, direction: 'down', history: [], tolerance: 3 });
    expect(result).toEqual({ best: 4, drawdown: 0, trend: null, status: 'ok' });
  });

  it('measures drawdown from the best value in either direction', () => {
    expect(
      evaluateIndicator({ value: 58, direction: 'up', history: [50, 62], tolerance: 5 }),
    ).toMatchObject({
      best: 62,
      drawdown: 4,
      status: 'near',
    });
    expect(
      evaluateIndicator({ value: 3, direction: 'down', history: [1, 2], tolerance: 3 }),
    ).toMatchObject({
      best: 1,
      drawdown: 2,
    });
  });

  it('is a dip within tolerance while the trend improves', () => {
    const result = evaluateIndicator({
      value: 59,
      direction: 'up',
      history: [50, 54, 60],
      tolerance: 5,
    });
    expect(result.trend?.heading).toBe('better');
    expect(result.status).toBe('dip');
  });

  it('breaches beyond tolerance, or on a sustained decline over the window', () => {
    expect(
      evaluateIndicator({ value: 2, direction: 'down', history: [0], tolerance: 1 }).status,
    ).toBe('breach');
    const declining = [70, 69.5, 69, 68.5, 68, 67.5, 67, 66.5, 66, 65.5];
    const sustained = evaluateIndicator({
      value: 68,
      direction: 'up',
      history: declining.map((v) => v + 2),
      tolerance: 5,
    });
    expect(sustained.trend?.heading).toBe('worse');
    expect(sustained.status).toBe('breach');
  });

  it('treats small or short declines as dips', () => {
    const noisy = evaluateIndicator({
      value: 98.5,
      direction: 'up',
      history: [98.8, 98.9, 98.9, 98.9, 98.5, 98.5, 98.6, 98.6, 98.6, 98.5],
      tolerance: 3,
    });
    expect(noisy).toMatchObject({ status: 'dip', trend: { heading: 'worse' } });
    const short = evaluateIndicator({ value: 3, direction: 'down', history: [1, 2], tolerance: 3 });
    expect(short.status).toBe('dip');
    const unbounded = evaluateIndicator({
      value: 30,
      direction: 'down',
      history: Array.from({ length: 12 }, (_, i) => i * 2),
      tolerance: null,
    });
    expect(unbounded.status).toBe('dip');
  });

  it('treats a flat trend as flat', () => {
    expect(
      evaluateIndicator({ value: 2, direction: 'down', history: [2, 2], tolerance: 0 }).trend
        ?.heading,
    ).toBe('flat');
  });
});

describe('countTolerance', () => {
  it('maps weights to tolerances', () => {
    expect(['critical', 'high', 'normal', 'low'].map((w) => countTolerance(w as never))).toEqual([
      0,
      1,
      3,
      null,
    ]);
  });
});
