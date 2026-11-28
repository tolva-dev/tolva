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

  it('breaches beyond tolerance, or when the trend turns worse', () => {
    expect(
      evaluateIndicator({ value: 2, direction: 'down', history: [0], tolerance: 1 }).status,
    ).toBe('breach');
    const worsening = evaluateIndicator({
      value: 3,
      direction: 'down',
      history: [1, 2],
      tolerance: null,
    });
    expect(worsening.trend?.heading).toBe('worse');
    expect(worsening.status).toBe('breach');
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
