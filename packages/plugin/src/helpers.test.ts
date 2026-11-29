import { describe, expect, it } from 'vitest';
import type { Rule } from './contract.ts';
import { definePlugin, fingerprint, outputOf, signalOf } from './helpers.ts';
import { pluginIssues } from './validate.ts';

const rule: Rule = {
  id: 'x/y',
  summary: 's',
  aspect: 'usability',
  severity: 'medium',
  uses: ['p'],
  detect: () => [],
};

describe('plugin helpers', () => {
  it('builds signals with a rule-scoped fingerprint', () => {
    const signal = signalOf(rule, 'x', {
      target: { kind: 'file', id: 'a' },
      location: null,
      message: 'm',
      key: ['a'],
      fixable: 'none',
    });
    expect(signal).toMatchObject({
      rule: 'x/y',
      module: 'x',
      severity: 'medium',
      value: {},
      fingerprint: fingerprint('x/y', 'a'),
    });
    expect(fingerprint('a', 'b')).toHaveLength(16);
  });

  it('reads provider outputs and accepts a defined plugin', () => {
    const provider = { id: 'p', run: async () => 1 };
    expect(
      outputOf(
        {
          outputs: new Map([['p', 1]]),
          facts: { languages: [], packageManagers: [], testRunners: [], ci: [] },
          ecosystems: [],
          config: undefined,
        },
        provider,
      ),
    ).toBe(1);
    expect(() =>
      outputOf(
        {
          outputs: new Map(),
          facts: { languages: [], packageManagers: [], testRunners: [], ci: [] },
          ecosystems: [],
          config: undefined,
        },
        provider,
      ),
    ).toThrow('provider p has not run');
    const plugin = definePlugin({
      name: 'p',
      modules: [{ id: 'm', summary: '', appliesTo: () => true, providers: [], rules: [rule] }],
    });
    expect(pluginIssues(plugin)).toEqual([]);
  });
});
