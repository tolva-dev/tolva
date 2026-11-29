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

  it('is empty without history', () => {
    expect(qualityStatus([], modules, {})).toEqual({
      commit: undefined,
      recordedAt: undefined,
      aspects: [],
    });
  });
});
