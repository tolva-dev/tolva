import { describe, expect, it } from 'vitest';
import type { Module, Rule } from '../contracts/module.ts';
import { qualityStatus } from './status.ts';

const rule: Omit<Rule, 'id' | 'aspect'> = {
  summary: 'R',
  severity: 'low',
  uses: [],
  detect: () => [],
};
const modules = [
  {
    id: 'm',
    summary: 'M',
    appliesTo: () => true,
    providers: [],
    rules: [
      { ...rule, id: 'm/a', aspect: 'security' as const },
      { ...rule, id: 'm/b', aspect: 'maintainability' as const },
      { ...rule, id: 'm/unrecorded', aspect: 'security' as const },
    ],
  },
] satisfies Module[];

describe('qualityStatus', () => {
  it('evaluates the latest recorded value of each known indicator against its history', () => {
    const entries = [
      { commit: 'c1', recordedAt: 't1', values: { 'm/a': 0, 'm/b': 5, gone: 1 } },
      { commit: 'c2', recordedAt: 't2', values: { 'm/a': 2, 'm/b': 4 } },
    ];
    const status = qualityStatus(entries, modules, { security: 'high' });
    expect(status).toMatchObject({ commit: 'c2', recordedAt: 't2' });
    expect(status.aspects.map((a) => [a.id, a.weight])).toEqual([
      ['security', 'high'],
      ['maintainability', 'normal'],
    ]);
    expect(status.aspects[0]?.indicators).toEqual([
      expect.objectContaining({
        id: 'm/a',
        value: 2,
        best: 0,
        drawdown: 2,
        tolerance: 1,
        status: 'breach',
      }),
    ]);
    expect(status.aspects[1]?.indicators[0]).toMatchObject({ id: 'm/b', value: 4, status: 'ok' });
  });

  it('judges a value metric in its own direction and unit (coverage/lines)', () => {
    const coverage: Rule = {
      ...rule,
      id: 'coverage/lines',
      aspect: 'maintainability',
      metric: { direction: 'up', unit: '%', value: () => undefined },
    };
    const entries = [50, 55, 60].map((value, index) => ({
      commit: `c${index}`,
      recordedAt: `t${index}`,
      values: { 'coverage/lines': value },
    }));
    const module = { ...modules[0], rules: [coverage] } as Module;
    expect(qualityStatus(entries, [module], {}).aspects[0]?.indicators[0]).toMatchObject({
      direction: 'up',
      unit: '%',
      best: 60,
      drawdown: 0,
      trend: { heading: 'better' },
      status: 'ok',
    });
  });

  it('never judges an informational metric', () => {
    const lines: Rule = {
      ...rule,
      id: 'metrics/code-lines',
      aspect: 'maintainability',
      metric: { direction: 'down', unit: 'lines', value: () => undefined, informational: true },
    };
    const entries = [100, 500].map((value, index) => ({
      commit: `c${index}`,
      recordedAt: `t${index}`,
      values: { 'metrics/code-lines': value },
    }));
    const module = { ...modules[0], rules: [lines] } as Module;
    expect(qualityStatus(entries, [module], {}).aspects[0]?.indicators[0]).toMatchObject({
      drawdown: 400,
      tolerance: null,
      status: 'ok',
    });
  });

  it('is empty without history', () => {
    expect(qualityStatus([], modules, {})).toEqual({
      commit: undefined,
      recordedAt: undefined,
      aspects: [],
    });
  });
});
