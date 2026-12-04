import type { WorkItem } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { measureFirst, measures } from './measure-first.ts';

const item = (kind: WorkItem['kind']) => ({ repo: 'o/r', kind }) as WorkItem;
const out = '/clone/.git/tolva-measure';

describe('measures', () => {
  it.each([
    ['record', true],
    ['verify', false],
  ] as const)('%s measures first: %s', (kind, expected) => {
    expect(measures(item(kind))).toBe(expected);
  });
});

describe('measureFirst', () => {
  it.each([
    ['a measure that wrote a bundle', { code: 0, output: '{}' }, ['--bundle', out]],
    ['a measure that failed', { code: 1, output: '{}' }, []],
    ['a measure that printed nothing', { code: 0, output: '' }, []],
  ])('passes the bundle on after %s', async (_case, ran, args) => {
    const log = vi.fn();
    const deps = { runCommand: vi.fn(async () => ran), log };
    expect(await measureFirst(item('record'), '/clone', deps)).toEqual(args);
    expect(deps.runCommand).toHaveBeenCalledWith(
      ['quality:measure', '--json', '--out', out],
      '/clone',
    );
    expect(log).toHaveBeenCalledWith(expect.objectContaining({ event: 'command', code: ran.code }));
  });

  it('logs a measure that could not start and measures without a bundle', async () => {
    const log = vi.fn();
    const runCommand = vi.fn(async () => Promise.reject(new Error('spawn ENOENT')));
    expect(await measureFirst(item('record'), '/clone', { runCommand, log })).toEqual([]);
    expect(log).toHaveBeenCalledWith({ event: 'error', repo: 'o/r', message: 'spawn ENOENT' });
  });
});
