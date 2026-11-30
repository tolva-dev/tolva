import { describe, expect, it } from 'vitest';
import type { Module, Provider, Rule } from '../contracts/module.ts';
import { withModuleRules } from './module-rules.ts';

const provider = (id: string): Provider => ({ id, run: async () => undefined });
const rule = (id: string): Rule => ({
  id,
  summary: id,
  aspect: 'maintainability',
  severity: 'low',
  uses: [],
  detect: () => [],
});
const module = (id: string): Module => ({
  id,
  summary: id,
  appliesTo: () => true,
  providers: [provider('shared')],
  rules: [rule(`${id}/own`)],
});
const toy = {
  moduleRules: [
    { module: 'a', providers: [provider('shared'), provider('toy')], rules: [rule('a/toy')] },
  ],
};

describe('withModuleRules', () => {
  it('appends an ecosystem’s rules and new providers to the module with that id', () => {
    const [a, b] = withModuleRules([module('a'), module('b')], [toy, {}]);
    expect(a?.rules.map((each) => each.id)).toEqual(['a/own', 'a/toy']);
    expect(a?.providers.map((each) => each.id)).toEqual(['shared', 'toy']);
    expect(b?.rules.map((each) => each.id)).toEqual(['b/own']);
  });

  it('joins once when the modules already carry the rules', () => {
    const once = withModuleRules([module('a')], [toy]);
    const twice = withModuleRules(once, [toy]);
    expect(twice[0]).toBe(once[0]);
  });
});
