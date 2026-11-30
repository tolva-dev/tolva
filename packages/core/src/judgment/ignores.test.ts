import { describe, expect, it } from 'vitest';
import type { IgnoreFile } from '../contracts/plugin.ts';
import { addedIgnores, ignoreFilePaths, readIgnoreFiles } from './ignores.ts';

const lines: IgnoreFile = {
  tool: 'tool',
  paths: ['**/.toolignore'],
  entries: (content) => {
    if (content === 'broken') throw new Error('cannot parse');
    return content.split('\n').filter(Boolean);
  },
};

describe('readIgnoreFiles', () => {
  const optional: IgnoreFile = { ...lines, tool: 'opt', optIn: 'readsConfig' };
  const module = {
    id: 'm',
    summary: 'm',
    appliesTo: () => true,
    providers: [],
    rules: [],
    ignoreFiles: [lines, optional],
  };

  it.each([
    ['without config', undefined, ['tool']],
    ['when the module does not opt in', { m: { readsConfig: false } }, ['tool']],
    ['when the module opts in', { m: { readsConfig: true } }, ['tool', 'opt']],
  ])('keeps the files the tools read %s', (_, config, tools) => {
    expect(readIgnoreFiles([module], config).map((file) => file.tool)).toEqual(tools);
  });
});

describe('ignoreFilePaths', () => {
  it('keeps the paths some ignore file matches', () => {
    expect(ignoreFilePaths(['src/a.ts', '.toolignore', 'sub/.toolignore'], [lines])).toEqual([
      '.toolignore',
      'sub/.toolignore',
    ]);
  });
});

describe('addedIgnores', () => {
  it.each([
    ['a new file', undefined, 'a\nb', '`a`, `b`'],
    ['an added entry', 'a', 'a\nb', '`b`'],
    ['a widened entry', 'a until 2026', 'a until 2027', '`a until 2027`'],
    ['a base it cannot parse', 'broken', 'a', '`a`'],
  ])('flags %s', (_, before, after, listed) => {
    expect(addedIgnores([{ path: '.toolignore', before, after }], [lines])).toEqual([
      { check: 'ignores-added', path: '.toolignore', message: `adds tool ignores: ${listed}` },
    ]);
  });

  it.each([
    ['a removed entry', 'a\nb', 'a'],
    ['a reordered file', 'a\nb', 'b\na'],
    ['a deleted file', 'a', undefined],
    ['a head it cannot parse', 'a', 'broken'],
  ])('passes %s', (_, before, after) => {
    expect(addedIgnores([{ path: '.toolignore', before, after }], [lines])).toEqual([]);
  });

  it('ignores files no tool reads', () => {
    expect(addedIgnores([{ path: 'notes.txt', after: 'a' }], [lines])).toEqual([]);
  });
});
