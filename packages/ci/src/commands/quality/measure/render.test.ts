import { describe, expect, it } from 'vitest';
import type { BundleManifest } from '@tolva/core';
import { renderMeasure } from './render.ts';

const manifest = {
  commit: 'abcdef1234',
  producers: [
    { id: 'coverage', side: 'repository', status: 'ran', version: '1.2', durationMs: 5 },
    { id: 'sbom', side: 'tolva', status: 'skipped', reason: 'not installed' },
    { id: 'lint', side: 'tolva', status: 'skipped' },
  ],
} as unknown as BundleManifest;

describe('renderMeasure', () => {
  it('names the commit, the directory, and each producer outcome', () => {
    expect(renderMeasure({ out: 'out', manifest }).split('\n')).toEqual([
      'Measured abcdef1 into out',
      '  repository coverage 1.2: ran in 5ms',
      '  tolva      sbom: skipped: not installed',
      '  tolva      lint: skipped: ',
    ]);
  });
});
