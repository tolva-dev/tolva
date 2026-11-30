import { describe, expect, it } from 'vitest';
import { listed } from './ignore-files.ts';
import { tomlItems, tomlTables } from './toml-tables.ts';

const tables = (text: string) =>
  tomlTables(text).map((table) => [table.header, Object.fromEntries(table.values)]);

describe('tomlTables', () => {
  it('reads tables, arrays of tables, and keys before the first header', () => {
    const text = [
      'title = "x" # a comment',
      '[[IgnoredVulns]]',
      'id = "GHSA-1"',
      'ignoreUntil = 2026-01-01',
      '',
      '[[IgnoredVulns]]',
      "id = 'GHSA-2'",
      'reason = "a # in a string"',
    ].join('\n');
    expect(tables(text)).toEqual([
      ['', { title: '"x"' }],
      ['IgnoredVulns', { id: '"GHSA-1"', ignoreUntil: '2026-01-01' }],
      ['IgnoredVulns', { id: "'GHSA-2'", reason: '"a # in a string"' }],
    ]);
  });

  it('joins a multi-line array onto one line', () => {
    const text = ['[allowlist]', 'paths = [', '  "a",', '  "b[0]", # why', ']', 'x = 1'].join('\n');
    expect(tables(text)).toEqual([['allowlist', { paths: '[ "a", "b[0]", ]', x: '1' }]]);
  });
});

describe('tomlItems', () => {
  it.each([
    ['["a", \'b,c\', ]', ['a', 'b,c']],
    ['"one"', ['one']],
    ['[]', []],
  ])('%s', (raw, items) => {
    expect(tomlItems(raw)).toEqual(items);
  });
});

describe('listed', () => {
  it.each([
    [
      ['a', 'b'],
      ['k: a', 'k: b'],
    ],
    ['a', ['k: a']],
    [{ x: 1 }, ['k: {"x":1}']],
    [undefined, []],
  ])('%j', (value, entries) => {
    expect(listed('k', value)).toEqual(entries);
  });
});
