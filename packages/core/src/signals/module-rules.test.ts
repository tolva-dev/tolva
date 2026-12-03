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

describe('withModuleRules feeding', () => {
  const ignores = { tool: 'toy', paths: ['.toyignore'], entries: () => [] };
  const feeder = {
    moduleRules: [
      {
        module: 'a',
        providers: [provider('toy')],
        rules: [],
        feeds: ['a/own'],
        ignoreFiles: [ignores],
      },
    ],
  };

  it('lets the fed rules read the added providers and adds their ignore files', () => {
    const [a] = withModuleRules([module('a')], [feeder]);
    expect(a?.rules.map((each) => [each.id, each.uses])).toEqual([['a/own', ['toy']]]);
    expect(a?.ignoreFiles).toEqual([ignores]);
  });

  it('feeds once when joined again', () => {
    const once = withModuleRules([module('a')], [feeder]);
    expect(withModuleRules(once, [feeder])[0]).toBe(once[0]);
  });
});
