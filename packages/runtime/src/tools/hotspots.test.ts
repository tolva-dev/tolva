import { codeHistory, type Module } from '@tolva/core';
import { toolsOf } from '@tolva/core/testing';
import { describe, expect, it } from 'vitest';
import { hotspotsOf } from './hotspots.ts';

const hotspots = [{ rank: 1, path: 'src/hot.ts', complexity: 40, commits: 12, score: 100 }];

describe('hotspotsOf', () => {
  const report = JSON.stringify({ schema: 1, files: [], couplings: [], hotspots });
  const tools = toolsOf({ 'tolva-metrics': report });
  const module = (providers: Module['providers']): Module => ({
    id: 'm',
    summary: 'm',
    appliesTo: () => true,
    providers,
    rules: [],
  });

  it('reads the hotspots when an active module reads the history', async () => {
    expect(await hotspotsOf([module([codeHistory])], tools)).toEqual(hotspots);
  });

  it('reads nothing otherwise', async () => {
    expect(await hotspotsOf([module([])], tools)).toEqual([]);
  });
});
