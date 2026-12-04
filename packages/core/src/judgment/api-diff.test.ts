import type { ApiFile, ApiSignature } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { diffApi, isBreaking } from './api-diff.ts';

const fn = (name: string, extra: Partial<ApiSignature> = {}): ApiSignature => ({
  ...{ name, kind: 'function', line: 1, exported: true, params: [] },
  ...extra,
});
const file = (path: string, ...signatures: ApiSignature[]): ApiFile => ({
  path,
  language: 'typescript',
  signatures,
});
const a = { name: 'a', optional: false, rest: false };

describe('diffApi', () => {
  it('reports a removed export as breaking and a new one as an addition', () => {
    const changes = diffApi([file('x.ts', fn('old'))], [file('x.ts', fn('fresh', { line: 3 }))]);
    expect(changes).toEqual([
      { kind: 'removed', path: 'x.ts', name: 'old', line: 1, detail: 'removed', public: true },
      { kind: 'added', path: 'x.ts', name: 'fresh', line: 3, detail: 'added', public: true },
    ]);
    expect(changes.map(isBreaking)).toEqual([true, false]);
  });

  it('reports an export that is no longer exported, with its visibility where written', () => {
    const base = [file('x.rs', fn('f', { visibility: 'pub' }))];
    const head = [file('x.rs', fn('f', { exported: false, visibility: 'pub(crate)' }))];
    expect(diffApi(base, head)).toEqual([
      {
        kind: 'visibility',
        ...{ path: 'x.rs', name: 'f', line: 1 },
        detail: 'no longer exported: `pub` → `pub(crate)`',
        public: true,
      },
    ]);
  });

  it('reports a newly exported function as an addition, and ignores what was never exported', () => {
    const base = [file('x.ts', fn('f', { exported: false }), fn('g', { exported: false }))];
    const head = [file('x.ts', fn('f'), fn('g', { exported: false, params: [a] }))];
    expect(diffApi(base, head).map((change) => [change.kind, change.name])).toEqual([
      ['added', 'f'],
    ]);
  });

  it('reports signature changes of a kept export', () => {
    const changes = diffApi([file('x.ts', fn('f'))], [file('x.ts', fn('f', { params: [a] }))]);
    expect(changes).toEqual([
      {
        kind: 'signature',
        path: 'x.ts',
        name: 'f',
        line: 1,
        detail: 'requires 1 parameters, was 0',
        public: true,
      },
    ]);
  });

  it('follows an export moved to another file of its language, by name and kind', () => {
    const base = [file('a.ts', fn('f')), file('b.ts')];
    expect(diffApi(base, [file('a.ts'), file('b.ts', fn('f', { line: 4 }))])).toEqual([]);
    expect(diffApi(base, [file('b.ts', fn('f', { params: [a] }))])).toEqual([
      {
        kind: 'signature',
        ...{ path: 'b.ts', name: 'f', line: 1 },
        detail: 'requires 1 parameters, was 0 (moved from `a.ts`)',
        public: true,
      },
    ]);
    const python = { ...file('b.py', fn('f')), language: 'python' };
    expect(diffApi(base, [python]).map((change) => change.kind)).toEqual(['removed', 'added']);
  });

  it('pairs same-named signatures of a file in their order', () => {
    const base = [file('x.ts', fn('get'), fn('get', { line: 2, params: [a] }))];
    const head = [file('x.ts', fn('get'))];
    expect(diffApi(base, head)).toEqual([
      { kind: 'removed', path: 'x.ts', name: 'get', line: 2, detail: 'removed', public: true },
    ]);
  });

  it('marks a breaking change public by the base and an addition by the head', () => {
    const base = [file('pub.ts', fn('a')), file('lib.ts', fn('b'))];
    const head = [file('pub.ts', fn('c')), file('lib.ts', fn('d'))];
    const scope = { base: new Set(['pub.ts']), head: new Set(['lib.ts']) };
    expect(diffApi(base, head, scope).map((change) => [change.name, change.public])).toEqual([
      ['b', false],
      ['d', true],
      ['a', true],
      ['c', false],
    ]);
  });

  it('compares no file the engine could not measure at either tree', () => {
    const base = [file('a.ts', fn('f')), file('b.ts', fn('g'))];
    const head = [file('b.ts', fn('g', { params: [a] }))];
    expect(diffApi(base, head, undefined, new Set(['a.ts', 'b.ts']))).toEqual([]);
    expect(diffApi(base, head, undefined, new Set(['a.ts'])).map((c) => c.kind)).toEqual([
      'signature',
    ]);
  });

  it('removes a named re-export a public file dropped', () => {
    const reexporting = (...names: string[]): ApiFile => ({
      ...file('index.ts'),
      reexported: names.map((name, index) => ({ name, line: index + 1 })),
    });
    const scope = { base: new Set(['index.ts']), head: new Set(['index.ts']) };
    expect(diffApi([reexporting('x', 'y')], [reexporting('y')], scope)).toEqual([
      {
        kind: 'removed',
        path: 'index.ts',
        name: 'x',
        line: 1,
        detail: 're-export removed',
        public: true,
      },
    ]);
    expect(diffApi([reexporting('x')], [], { ...scope, base: new Set() })).toEqual([
      expect.objectContaining({ name: 'x', public: false }),
    ]);
  });
});
