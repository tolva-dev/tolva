import type { Signal } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { withHotspots } from './hotspots.ts';
import type { Candidate } from './select.ts';

const signal = (path: string | undefined) =>
  ({ location: path === undefined ? null : { path } }) as Signal;

function candidate(...paths: (string | undefined)[]): Candidate {
  return {
    rule: 'm/r',
    summary: 'r',
    module: 'm',
    weight: 'normal',
    status: 'ok',
    value: 1,
    signals: paths.map(signal),
    fixer: 'agent',
  };
}

const hotspots = [
  { rank: 1, path: 'src/hot.ts', complexity: 40, commits: 12, score: 100 },
  { rank: 2, path: 'src/warm.ts', complexity: 10, commits: 6, score: 12.5 },
];

describe('withHotspots', () => {
  it.each([
    ['the hottest file among its signals', ['src/warm.ts', 'src/hot.ts'], 100],
    ['one hotspot', ['src/warm.ts', 'README.md'], 12.5],
    ['none without a hotspot', ['README.md', undefined], undefined],
  ])('gives %s', (_, paths, expected) => {
    const [annotated] = withHotspots([candidate(...paths)], hotspots);
    expect(annotated?.hotspot).toBe(expected);
  });
});
