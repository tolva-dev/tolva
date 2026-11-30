import { describe, expect, it } from 'vitest';
import { lineDiff, unifiedHunks } from './line-diff.ts';
import { changedPaths, treeDiff } from './tree-diff.ts';

const tree = (files: Record<string, string | Uint8Array>) =>
  new Map(
    Object.entries(files).map(([path, content]) => [
      path,
      typeof content === 'string' ? new TextEncoder().encode(content) : content,
    ]),
  );

describe('lineDiff', () => {
  it.each([
    [
      ['a', 'b', 'c'],
      ['a', 'x', 'c'],
      [' a', '-b', '+x', ' c'],
    ],
    [['a'], ['a', 'b'], [' a', '+b']],
    [['a', 'b'], ['b'], ['-a', ' b']],
    [[], ['a'], ['+a']],
  ])('edits %j into %j', (a, b, expected) => {
    expect(lineDiff(a, b).map((op) => `${op.kind}${op.line}`)).toEqual(expected);
  });
});

describe('unifiedHunks', () => {
  it('splits distant changes into hunks with three lines of context', () => {
    const before = Array.from({ length: 20 }, (_, index) => `line ${index + 1}`);
    const after = before.map((line, index) => (index === 1 || index === 17 ? `${line}!` : line));
    const hunks = unifiedHunks(lineDiff(before, after));
    expect(hunks.filter((line) => line.startsWith('@@'))).toEqual([
      '@@ -1,5 +1,5 @@',
      '@@ -15,6 +15,6 @@',
    ]);
  });

  it('starts a hunk that only adds to an empty file at zero', () => {
    expect(unifiedHunks(lineDiff([], ['a']))).toEqual(['@@ -0,0 +1,1 @@', '+a']);
  });
});

describe('treeDiff', () => {
  const before = tree({
    'a.py': 'x = 1\n',
    'gone.py': 'old\n',
    'logo.png': new Uint8Array([0, 1]),
  });
  const after = tree({ 'a.py': 'x = 2\n', 'new.py': 'new\n', 'logo.png': new Uint8Array([0, 2]) });

  it('diffs text files and names binary ones', () => {
    expect(treeDiff(before, after).split('\n')).toEqual([
      'diff --git a/a.py b/a.py',
      '--- a/a.py',
      '+++ b/a.py',
      '@@ -1,1 +1,1 @@',
      '-x = 1',
      '+x = 2',
      'diff --git a/gone.py b/gone.py',
      '--- a/gone.py',
      '+++ /dev/null',
      '@@ -1,1 +0,0 @@',
      '-old',
      'diff --git a/logo.png b/logo.png',
      'Binary file logo.png differs',
      'diff --git a/new.py b/new.py',
      '--- /dev/null',
      '+++ b/new.py',
      '@@ -0,0 +1,1 @@',
      '+new',
    ]);
  });

  it('lists added and changed paths', () => {
    expect(changedPaths(before, after)).toEqual({
      added: ['new.py'],
      changed: ['a.py', 'logo.png'],
    });
  });
});
