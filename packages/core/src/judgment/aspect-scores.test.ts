import { describe, expect, it } from 'vitest';
import { scoredHistory, scoredModules } from './aspect-scores.fixtures.ts';
import { repositoryTradeoff, type RepositoryTradeoffInput } from './aspect-scores.ts';

const weights = { maintainability: 'high' } as const;

function scored(extra: Partial<RepositoryTradeoffInput> = {}) {
  const input = { entries: scoredHistory, modules: scoredModules, weights, policy: {} };
  return repositoryTradeoff({ ...input, ...extra });
}

describe('repositoryTradeoff', () => {
  it('sums each aspect from the first commit of the window, per commit', () => {
    expect(scored().points.map(({ commit, net, aspects }) => ({ commit, net, aspects }))).toEqual([
      { commit: 'c1', net: 0, aspects: {} },
      { commit: 'c2', net: 1, aspects: { maintainability: 2, 'performance-efficiency': -1 } },
      { commit: 'c3', net: 3, aspects: { maintainability: 4, 'performance-efficiency': -1 } },
      { commit: 'c4', net: 0, aspects: { maintainability: 2, 'performance-efficiency': -2 } },
    ]);
  });

  it('scores the aspects, the net and its trend', () => {
    const tradeoff = scored();
    expect(tradeoff).toMatchObject({ window: 30, commits: 4, net: 0, class: 'neutral', band: 0.5 });
    expect(tradeoff.trend).toEqual({ slope: 0.2, heading: 'better' });
    expect(tradeoff.aspects).toEqual([
      {
        ...{ aspect: 'maintainability', weight: 'high', score: 2, indicators: 2 },
        trend: { slope: 0.8, heading: 'better' },
      },
      {
        ...{ aspect: 'performance-efficiency', weight: 'normal', score: -2, indicators: 1 },
        trend: { slope: -0.6, heading: 'worse' },
      },
    ]);
  });

  it('names the biggest movers and which aspect paid for which', () => {
    const tradeoff = scored();
    expect(tradeoff.movers.map(({ id, from, to, score }) => [id, from, to, score])).toEqual([
      ['lint/x', 10, 7, 6],
      ['metrics/code-lines', 1000, 1200, -4],
      ['perf/slow', 3, 9, -2],
    ]);
    expect(tradeoff.payers).toEqual([
      ...[{ gainer: 'maintainability', payer: 'performance-efficiency', gain: 2, cost: -2 }].map(
        (pair) => ({ ...pair, opposite: 1 }),
      ),
    ]);
  });

  it.each([
    ['the last commits of the window', { window: 2 }, -3, 'worse'],
    ['the policy scale of an indicator', { policy: { scales: { 'perf/slow': 1 } } }, -4, 'worse'],
    ['a wider neutral band', { policy: { neutral: 5 } }, 0, 'neutral'],
  ] as const)('reads %s', (_, extra, net, netClass) => {
    expect(scored(extra)).toMatchObject({ net, class: netClass });
  });

  it('has no trend, movers, or payers without history', () => {
    expect(scored({ entries: [] })).toMatchObject({
      ...{ commits: 0, net: 0, trend: null, aspects: [], points: [], movers: [], payers: [] },
    });
  });
});
