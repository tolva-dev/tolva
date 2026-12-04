import { describe, expect, it } from 'vitest';
import type { Ecosystem, Provider, StrictSetting } from '@tolva/plugin';
import { fingerprint } from '@tolva/plugin';
import { signalsOf } from '@tolva/core/testing';
import { types } from './index.ts';

const lax: Provider<StrictSetting[]> = {
  id: 'toy-settings',
  appliesTo: (facts) => facts.languages.includes('toy'),
  run: async () => [
    { path: 'toy.json', message: 'strict mode is off' },
    { path: 'a/toy.conf', line: 3, setting: 'Nullable', message: 'Nullable is off' },
  ],
};
const toy: Ecosystem = {
  id: 'toy',
  moduleRules: [{ module: 'types', providers: [lax], rules: [], feeds: ['types/strict-off'] }],
};

describe('types/strict-off', () => {
  it('reports what the fed providers find, keyed by path and setting', async () => {
    const signals = await signalsOf(types, {}, { languages: ['toy'] }, [toy]);
    expect(
      signals.map((s) => [s.rule, s.message, s.location?.path, s.location?.startLine]),
    ).toEqual([
      ['types/strict-off', 'Nullable is off', 'a/toy.conf', 3],
      ['types/strict-off', 'strict mode is off', 'toy.json', 1],
    ]);
    expect(signals.map((s) => s.fingerprint)).toEqual([
      fingerprint('types/strict-off', 'a/toy.conf', 'Nullable'),
      fingerprint('types/strict-off', 'toy.json'),
    ]);
  });

  it('applies the module where a fed provider applies', () => {
    expect(types.appliesTo({ ...noLanguages, languages: ['toy'] }, [toy])).toBe(true);
    expect(types.appliesTo(noLanguages, [toy])).toBe(false);
  });
});

const noLanguages = { languages: [], packageManagers: [], testRunners: [], ci: [] };
