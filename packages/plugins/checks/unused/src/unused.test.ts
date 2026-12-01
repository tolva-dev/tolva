import { describe, expect, it } from 'vitest';
import { noFacts, signalsOf } from '@tolva/core/testing';
import { toyFinder, toyLanguage } from './unused.fixtures.ts';
import { unused } from './index.ts';

const facts = { packageManagers: ['toy'] };
const found = async (ecosystems = [toyLanguage()]) =>
  (await signalsOf(unused, {}, facts, ecosystems)).map((s) => [s.rule, s.message, s.fixable]);

describe('unused module', () => {
  it('reports what the fed providers find, outside generated files', async () => {
    expect((await found()).toSorted()).toEqual([
      ['unused/dependency', 'left-pad in dependencies of toy.json is unused', 'deterministic'],
      [
        'unused/dev-dependency',
        'chalk in devDependencies of pkg/toy.json is unused',
        'deterministic',
      ],
      ['unused/export', 'helper is exported but not used', 'agent'],
      ['unused/export', 'type Shape is exported but not used', 'agent'],
      ['unused/file', 'src/orphan.toy is not used', 'agent'],
    ]);
  });

  it('marks dependencies of a manifest no ecosystem edits as not fixable', async () => {
    const plain = { ...toyLanguage(), manifestEdits: [] };
    const fixable = (await found([plain])).filter(([rule]) => rule === 'unused/dependency');
    expect(fixable).toEqual([['unused/dependency', expect.any(String), 'none']]);
  });

  it('skips the rules a fed provider failed for', async () => {
    const failing = { ...toyFinder, run: async () => Promise.reject(new Error('crashed')) };
    expect(await found([toyLanguage(failing)])).toEqual([]);
  });

  it('applies where a fed provider applies', () => {
    const picky = { ...toyFinder, appliesTo: () => false };
    expect(unused.appliesTo(noFacts, [toyLanguage()])).toBe(true);
    expect(unused.appliesTo(noFacts, [toyLanguage(picky)])).toBe(false);
    expect(unused.appliesTo(noFacts, [{ id: 'bare' }])).toBe(false);
  });
});
