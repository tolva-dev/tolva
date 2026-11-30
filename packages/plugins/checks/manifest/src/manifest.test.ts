import { describe, expect, it } from 'vitest';
import type { Ecosystem } from '@tolva/core';
import { signalsOf } from '@tolva/core/testing';
import { manifest } from './index.ts';

const toy: Ecosystem = {
  id: 'toy',
  linters: [
    { language: 'toy', covers: ['toyscript'], configs: ['.toylint.*'] },
    { language: 'inline', configs: ['inline.cfg'], inline: async () => true },
  ],
};
const facts = { languages: ['toy', 'toyscript', 'inline', 'unlinted'] };

describe('manifest module', () => {
  it('reports languages without a linter configuration', async () => {
    const files = { 'package.json': '{}' };
    const signals = await signalsOf(manifest, files, facts, [toy]);
    expect(signals.map((s) => s.value.language)).toEqual(['toy']);
    const linted = { ...files, 'sub/.toylint.yml': '' };
    expect(await signalsOf(manifest, linted, facts, [toy])).toEqual([]);
    expect(await signalsOf(manifest, files, facts)).toEqual([]);
  });
});
