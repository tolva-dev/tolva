import { describe, expect, it } from 'vitest';
import type { FileSystem } from './contract.ts';
import { anchored, firstSentence, withFiles } from './tool-files.ts';

const filesOf = (files: Record<string, string>): FileSystem => ({
  read: async (path) => files[path],
  glob: async () => Object.keys(files),
});

const finding = (path: string, line: number, code = 'X1') =>
  ({ path, line, code, message: 'm', severity: 'low' }) as const;

describe('withFiles', () => {
  it('appends the files under the checkout', () => {
    const tool = { name: 't', version: '1.0.0', launcher: 'binary' as const, run: ['-f', 'json'] };
    expect(withFiles(tool, ['a/Dockerfile', 'b.sh']).run).toEqual([
      '-f',
      'json',
      '{root}/a/Dockerfile',
      '{root}/b.sh',
    ]);
  });
});

describe('anchored', () => {
  it('anchors findings by line text and occurrence, not line number', async () => {
    const fs = filesOf({ a: 'x\n  run $y\nrun $y\n', b: 'run $y\n' });
    const found = await anchored(
      [finding('a', 2), finding('a', 3), finding('a', 3, 'X2'), finding('b', 1), finding('c', 4)],
      fs,
    );
    expect(found.map((each) => each.anchor)).toEqual([
      'run $y#1',
      'run $y#2',
      'run $y#1',
      'run $y#1',
      '#1',
    ]);
    expect(found[0]?.text).toBe('  run $y');
  });
});

describe('firstSentence', () => {
  it.each([
    ['label "x" is unknown. available labels are "a", "b"', 'label "x" is unknown.'],
    ['no period here', 'no period here'],
    ['ends with a period.', 'ends with a period.'],
  ])('keeps the first sentence of %s', (message, expected) => {
    expect(firstSentence(message)).toBe(expected);
  });
});
