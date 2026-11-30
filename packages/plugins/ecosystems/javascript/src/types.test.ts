import { describe, expect, it } from 'vitest';
import type { Module } from '@tolva/core';
import { signalsOf } from '@tolva/core/testing';
import { javascript } from './index.ts';
import { typescriptEscapes } from './types.ts';

const types: Module = {
  id: 'types',
  summary: 'types',
  appliesTo: () => true,
  providers: [],
  rules: [],
};
const ts = { languages: ['typescript'] };

describe('typescript escapes', () => {
  it.each([
    ['const a: any = 1;', true],
    ['const c = d as any;', true],
    ['f(<any>x);', true],
    ['let xs: any[] = [];', true],
    ['// @ts-ignore', true],
    ['/* @ts-nocheck */', true],
    ['type AnyReport = A;', false],
    ['const company = 1;', false],
  ])('%s → %s', (line, escapes) => {
    const matches = typescriptEscapes.code.test(line) || typescriptEscapes.directive.test(line);
    expect(matches).toBe(escapes);
  });
});

describe('types rules: strict mode', () => {
  const config = async (text: string) =>
    (await signalsOf(types, { 'tsconfig.json': text }, ts, [javascript])).map((s) => s.rule);

  it('reports strict mode off unless a base config may enable it', async () => {
    expect(await config('{\n  // no strict\n  "compilerOptions": {}\n}')).toEqual([
      'types/strict-off',
    ]);
    expect(await config('{ "compilerOptions": { "strict" : false } }')).toEqual([
      'types/strict-off',
    ]);
    expect(await config('{ "compilerOptions": { "strict": true, } }')).toEqual([]);
    expect(await config('{ "extends": "@tsconfig/strictest" }')).toEqual([]);
    const base = await signalsOf(types, { 'tsconfig.base.json': '{}' }, ts, [javascript]);
    expect(base.map((s) => s.location?.path)).toEqual(['tsconfig.base.json']);
  });
});
