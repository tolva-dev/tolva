import { describe, expect, it } from 'vitest';
import { blobUpdates, jsonEntries, keyedEntries, lineEntries, type Entry } from './blob-updates.ts';
import { keyLine, tableUpdates } from './table-updates.ts';

const pairs = (text: string): Entry[] =>
  text
    .split('\n')
    .filter(Boolean)
    .map((line) => line.split(' ') as unknown as Entry);
const changed = (base: string | undefined, head: string | undefined) => ({
  path: 'deps.lock',
  added: [],
  removed: [],
  ...(base !== undefined && { base }),
  ...(head !== undefined && { head }),
});
const read = (base?: string, head?: string) =>
  blobUpdates(changed(base, head), 'test', pairs)?.map(({ name, from, to }) => [name, from, to]);

describe('blobUpdates', () => {
  it.each([
    ['a 1.0\nb 2.0', 'a 1.1\nb 2.0', [['a', '1.0', '1.1']]],
    ['a 1.0', 'a 1.0\nc 3.0', []],
    ['a 1.0\nc 3.0', 'a 1.0', []],
    ['a 1.0\na 2.0', 'a 1.0\na 2.1', [['a', '2.0', '2.1']]],
    [
      'a 1.9\na 1.10',
      'a 1.11\na 2.0',
      [
        ['a', '1.9', '1.11'],
        ['a', '1.10', '2.0'],
      ],
    ],
    ['a 1.0', 'a 1.0\na 2.0', []],
  ])('compares %j with %j', (base, head, expected) => {
    expect(read(base, head)).toEqual(expected);
  });

  it('gives up when a side is missing or unreadable', () => {
    expect(read(undefined, 'a 1.0')).toBeUndefined();
    expect(read('a 1.0', undefined)).toBeUndefined();
    expect(blobUpdates(changed('{', '{}'), 'test', () => undefined)).toBeUndefined();
  });
});

describe('tableUpdates with whole files', () => {
  const lock = (serde: string) =>
    `version = 4\n\n[[package]]\nname = "itoa"\nversion = "1.0.15"\n\n[[package]]\nname = "serde"\nversion = "${serde}"\ndependencies = [\n "itoa",\n]\n`;

  it('reads a package whose name is far from its changed version', () => {
    const file = { ...changed(lock('1.0.218'), lock('1.0.219')), path: 'Cargo.lock' };
    expect(tableUpdates(file, 'cargo')).toEqual([
      { ecosystem: 'cargo', name: 'serde', from: '1.0.218', to: '1.0.219', path: 'Cargo.lock' },
    ]);
  });
});

describe('entry parsers', () => {
  it('walks key lines over a whole file from a start key', () => {
    const lines = { key: keyLine(/^"([^"]+)": \{$/), version: /^"v": "([^"]+)"/ };
    const text = '"v": "0"\n"a": {\n  "v": "1"\n}\n"b": {\n  "v": "2"\n}';
    expect(keyedEntries(text, lines)).toEqual([
      ['a', '1'],
      ['b', '2'],
    ]);
    expect(keyedEntries(text, lines, 'root')[0]).toEqual(['root', '0']);
  });

  it('reads JSON or gives up, and matches lines', () => {
    const pick = (json: unknown) => Object.entries(json as Record<string, string>);
    expect(jsonEntries('{"a":"1"}', pick)).toEqual([['a', '1']]);
    expect(jsonEntries('not json', pick)).toBeUndefined();
    expect(lineEntries('a=1\nnope\nb=2', /^(\w+)=(\d+)$/)).toEqual([
      ['a', '1'],
      ['b', '2'],
    ]);
  });
});
