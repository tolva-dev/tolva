import { join } from 'node:path';
import type { Module } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { compareVersions, pinnedTools, unpinnedEntries } from './pinned.ts';

const tool = (name: string, version: string) => ({ name, version, launcher: 'binary', run: [] });

describe('pinnedTools', () => {
  it('collects the versions modules and their providers require, by tool', () => {
    const modules = [
      { requires: { tools: [tool('engine', '0.12.0')] }, providers: [] },
      { providers: [{ requires: { tools: [tool('engine', '0.13.0'), tool('lint', '1.0.0')] } }] },
    ] as unknown as Module[];
    expect(pinnedTools(modules)).toEqual(
      new Map([
        ['engine', new Set(['0.12.0', '0.13.0'])],
        ['lint', new Set(['1.0.0'])],
      ]),
    );
  });
});

describe('unpinnedEntries', () => {
  const root = '/cache/tools';
  const entry = (...parts: string[]) => ({ path: join(root, ...parts), bytes: 1, mtimeMs: 0 });
  const pinned = new Map([['engine', new Set(['0.12.0'])]]);

  it('picks outputs of versions older than the pinned one, keeping newer and unknown tools', () => {
    const entries = [
      entry('engine', '0.9.0', 'a.json'),
      entry('engine', '0.11.0', 'b.json'),
      entry('engine', '0.12.0', 'c.json'),
      entry('engine', '0.13.0', 'd.json'),
      entry('other', '0.1.0', 'e.json'),
    ];
    expect(unpinnedEntries(entries, root, pinned).map((each) => each.path)).toEqual([
      join(root, 'engine', '0.9.0', 'a.json'),
      join(root, 'engine', '0.11.0', 'b.json'),
    ]);
  });
});

describe('compareVersions', () => {
  it.each([
    ['0.9.0', '0.12.0', -1],
    ['v1.2', '1.2.0', 0],
    ['2.0.0', '1.99.9', 1],
  ])('orders %s against %s', (left, right, sign) => {
    expect(Math.sign(compareVersions(left, right))).toBe(sign);
  });
});
