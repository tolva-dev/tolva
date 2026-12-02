import type { DiffFile, UpdateType } from '@tolva/core';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { builtins } from '../../../runtime/builtins/index.ts';
import { updateReaders } from '../review/dependency/readers.ts';
import { dependencyJumpOf, dependencyOf, selectionChange } from './selection-change.ts';

const manifest = (removed: string[], added: string[]): DiffFile => ({
  path: 'package.json',
  removed,
  added,
  addedLines: [],
});
const bump = (name: string, from: string, to: string) =>
  manifest([`"${name}": "^${from}",`], [`"${name}": "^${to}",`]);

async function diffOf(files: DiffFile[]) {
  const root = await mkdtemp(join(tmpdir(), 'tolva-selection-'));
  return { files, revisions: { root, base: 'a', head: 'b' }, readers: updateReaders(builtins) };
}

describe('dependencyJumpOf', () => {
  it.each<[string, DiffFile[], string, UpdateType]>([
    ['a major bump', [bump('vite', '7.4.1', '8.0.0')], 'Bump vite', 'major'],
    [
      'the largest of several',
      [bump('a', '1.0.0', '1.0.1'), bump('b', '2.1.0', '2.2.0')],
      '',
      'minor',
    ],
    ['the title when no reader knows the file', [], 'Bump x from 1.2.0 to 2.0.0', 'major'],
    ['nothing readable', [], 'Update dependencies', 'unknown'],
  ])('reads %s', async (_, files, title, expected) => {
    expect(await dependencyJumpOf(await diffOf(files), title)).toBe(expected);
  });
});

describe('dependencyOf', () => {
  it.each<[string, DiffFile[], string, string]>([
    ['the largest jump', [bump('a', '1.0.0', '1.0.1'), bump('b', '2.1.0', '3.0.0')], '', 'b'],
    ['the title', [], 'chore(deps): bump vite from 7.4.1 to 8.0.0', 'vite'],
    ['nothing', [], 'Weekly updates', ''],
  ])('names %s', async (_, files, title, expected) => {
    expect((await dependencyOf(await diffOf(files), title)).name).toBe(expected);
  });
});

describe('selectionChange', () => {
  it('names the rule of an Improve branch and nothing else for people', async () => {
    const diff = await diffOf([bump('vite', '7.4.1', '8.0.0')]);
    const pull = { headRef: 'tolva/improve/duplicates-block', title: 'T' };
    expect(await selectionChange('improve', pull, diff)).toEqual({
      origin: 'improve',
      improveRule: 'duplicates-block',
    });
    expect(await selectionChange('human', pull, diff)).toEqual({ origin: 'human' });
    expect(await selectionChange('dependency', pull, diff)).toEqual({
      origin: 'dependency',
      dependencyJump: 'major',
      dependency: 'vite',
    });
  });
});
