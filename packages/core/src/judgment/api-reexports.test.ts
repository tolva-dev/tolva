import type { ApiFile, ApiSignature } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { reexportChanges } from './api-reexports.ts';

const fn = (name: string, exported = true): ApiSignature => ({
  ...{ name, kind: 'function', line: 1, exported, params: [] },
});
const entry = (names: string[], ...signatures: ApiSignature[]): ApiFile => ({
  path: 'src/index.ts',
  language: 'typescript',
  signatures,
  reexported: names.map((name, index) => ({ name, line: index + 1 })),
});
const dropped = (base: ApiFile[], head: ApiFile[]) =>
  reexportChanges(base, head).map((change) => change.name);

describe('reexportChanges', () => {
  it.each([
    ['kept', [entry(['a'])], [entry(['a'])], []],
    ['dropped', [entry(['a', 'b'])], [entry(['b'])], ['a']],
    ['file gone', [entry(['a'])], [], ['a']],
    ['declared in place', [entry(['a'])], [entry([], fn('a'))], []],
    ['declared but not exported', [entry(['a'])], [entry([], fn('a', false))], ['a']],
    ['carried by a glob at the head', [entry(['a'])], [entry(['*'])], []],
    ['a glob dropped (names unknown)', [entry(['*'])], [entry([])], []],
  ])('%s', (_, base, head, expected) => {
    expect(dropped(base, head)).toEqual(expected);
  });

  it('is public where the base says the file is', () => {
    const [change] = reexportChanges([entry(['a'])], [], new Set(['src/other.ts']));
    expect(change).toMatchObject({ kind: 'removed', line: 1, public: false });
  });
});
