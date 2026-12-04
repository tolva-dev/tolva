import { describe, expect, it } from 'vitest';
import { fedModule, signalsOf } from '@tolva/core/testing';
import { javascript } from './index.ts';
import { typescriptEscapes } from './types.ts';

const types = fedModule('types', 'types/strict-off', javascript);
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

describe('tsconfig feeding types/strict-off', () => {
  const settings = async (files: Record<string, string>, facts = ts) =>
    (await signalsOf(types, files, facts, [javascript])).map((s) => s.value);
  const config = (text: string) => settings({ 'tsconfig.json': text });
  const off = [{ path: 'tsconfig.json', message: 'strict mode is off' }];

  it('reports strict mode off unless a base config may enable it', async () => {
    expect(await config('{\n  // no strict\n  "compilerOptions": {}\n}')).toEqual(off);
    expect(await config('{ "compilerOptions": { "strict" : false } }')).toEqual(off);
    expect(await config('{ "compilerOptions": { "strict": true, } }')).toEqual([]);
    expect(await config('{ "extends": "@tsconfig/strictest" }')).toEqual([]);
    expect(await settings({ 'tsconfig.base.json': '{}' })).toEqual([
      { path: 'tsconfig.base.json', message: 'strict mode is off' },
    ]);
  });

  it('reads tsconfig only in TypeScript repositories', async () => {
    expect(await settings({ 'tsconfig.json': '{}' }, { languages: ['javascript'] })).toEqual([]);
  });
});
