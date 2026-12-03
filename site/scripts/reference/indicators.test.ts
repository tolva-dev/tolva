import type { Module, Provider, Rule } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { indicatorSections, needsOf } from './indicators.ts';

const tool = (name: string) => ({ name, version: '1.0.0', launcher: 'binary' as const, run: [] });
const provider = (id: string, requires?: Provider['requires']): Provider => ({
  id,
  ...(requires && { requires }),
  run: async () => undefined,
});
const rule = (id: string, extra: Partial<Rule> = {}): Rule => ({
  id,
  summary: id,
  aspect: 'maintainability',
  severity: 'low',
  uses: ['plain'],
  detect: () => [],
  ...extra,
});
const module = (rules: Rule[], extra: Partial<Module> = {}): Module => ({
  id: 'sample',
  summary: 'Sample',
  appliesTo: () => true,
  providers: [
    provider('plain'),
    provider('a', { tools: [tool('alpha')] }),
    provider('b', { tools: [tool('beta')] }),
  ],
  rules,
  ...extra,
});

describe('needsOf', () => {
  it.each([
    ['nothing', module([]), rule('x'), '—'],
    [
      'module artifacts',
      module([], { requires: { artifacts: ['tolva-tests'] } }),
      rule('x'),
      '`tolva-tests`',
    ],
    ['one provider tool', module([]), rule('x', { uses: ['a', 'plain'] }), 'alpha 1.0.0'],
    ['an optional provider tool', module([]), rule('x', { uses: ['plain', 'a'] }), '—'],
    [
      'alternative providers',
      module([]),
      rule('x', { uses: ['a', 'b'] }),
      'alpha 1.0.0 or beta 1.0.0',
    ],
    ['an opt-in', module([], { requires: { optIn: 'run' } }), rule('x'), '`run: true`'],
  ])('renders %s', (_, mod, r, expected) => {
    expect(needsOf(mod, r)).toBe(expected);
  });
});

describe('indicatorSections', () => {
  const metric = { direction: 'up' as const, unit: '%', value: () => 1 };
  const rules = [
    rule('sample/count', { thresholds: [{ key: 'max', default: 3 }] }),
    rule('sample/value', { metric }),
    rule('sample/raw', { metric: { ...metric, unit: 'lines', informational: true } }),
    rule('sample/size', {
      metric: { ...metric, unit: 'lines', informational: true, kind: 'size' },
    }),
  ];
  const lines = indicatorSections([module(rules)]);

  it('lists a count with its threshold key and a metric with its unit and direction', () => {
    expect(lines).toContain('## maintainability');
    expect(lines.join('\n')).toContain(
      '| `sample/count` | signal count | signals | down | sample | — | `modules.sample.max` (default 3) |',
    );
    expect(lines.join('\n')).toContain(
      '| `sample/value` | value metric | % | up | sample | — | — |',
    );
    expect(lines.join('\n')).toContain(
      '| `sample/raw` | raw value | lines | up | sample | — | — |',
    );
    expect(lines.join('\n')).toContain(
      '| `sample/size` | raw value, size | lines | up | sample | — | — |',
    );
  });

  it('marks an aspect without indicators', () => {
    expect(lines.join('\n')).toContain('## portability\n\nNo built-in indicators.');
  });
});
