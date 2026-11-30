import { describe, expect, it } from 'vitest';
import { keyedUpdates, keyLine, tableUpdates } from './table-updates.ts';

const lockfile = (path: string, hunks: string[][]) => ({ path, added: [], removed: [], hunks });

describe('tableUpdates', () => {
  it('names a changed version line by the name line before it in the hunk', () => {
    const file = lockfile('Cargo.lock', [
      [
        ' [[package]]',
        ' name = "itoa"',
        '-version = "1.0.14"',
        '+version = "1.0.15"',
        ' source = "registry+https://registry.test/index"',
        '-checksum = "aaa"',
        '+checksum = "bbb"',
        ' ',
        ' [[package]]',
        ' name = "libc"',
        ' version = "0.2.170"',
      ],
      [' name = "serde"', '-version = "1.0.218"', '+version = "1.0.219"'],
    ]);
    expect(tableUpdates(file, 'cargo')).toEqual([
      { ecosystem: 'cargo', name: 'itoa', from: '1.0.14', to: '1.0.15', path: 'Cargo.lock' },
      { ecosystem: 'cargo', name: 'serde', from: '1.0.218', to: '1.0.219', path: 'Cargo.lock' },
    ]);
  });

  it('pairs nothing when one package replaces another or the file has no hunks', () => {
    const replaced = lockfile('uv.lock', [
      ['-name = "a"', '-version = "1.0"', '+name = "b"', '+version = "2.0"'],
    ]);
    expect(tableUpdates(replaced, 'pip')).toEqual([]);
    expect(tableUpdates({ path: 'uv.lock', added: [], removed: [] }, 'pip')).toEqual([]);
  });
});

describe('keyedUpdates', () => {
  it('names versions by the key a reader sets, keeping the key per side', () => {
    const lines = { key: keyLine(/^"([^"]+)": \{$/), version: /^"resolved": "([^"]+)",?$/ };
    const file = lockfile('packages.lock.json', [
      [
        '   "Serilog": {',
        '     "type": "Direct",',
        '-    "resolved": "4.0.0",',
        '+    "resolved": "4.1.0",',
        '   },',
        '-  "Old": {',
        '+  "New": {',
        '-    "resolved": "1.0.0",',
        '+    "resolved": "2.0.0",',
      ],
    ]);
    const updates = keyedUpdates(file, 'nuget', lines);
    expect(updates.map(({ name, from, to }) => [name, from, to])).toEqual([
      ['Serilog', '4.0.0', '4.1.0'],
    ]);
  });
});
