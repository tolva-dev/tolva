import { describe, expect, it } from 'vitest';
import { bundleMeasured, parseManifest } from './bundle.ts';

const manifest = { version: 1, tolva: '0.1.0', commit: 'c1', tree: 't1', dirty: false };

describe('parseManifest', () => {
  it.each([
    ['a manifest', { ...manifest, producers: [], artifacts: [] }, true],
    ['another version', { ...manifest, version: 2, producers: [], artifacts: [] }, false],
    ['no producers', manifest, false],
    ['no commit', { ...manifest, commit: 1, producers: [], artifacts: [] }, false],
  ])('%s', (_, value, valid) => {
    expect(parseManifest(JSON.stringify(value)) !== undefined).toBe(valid);
  });

  it('reads no manifest from missing or broken text', () => {
    expect(parseManifest(undefined)).toBeUndefined();
    expect(parseManifest('{')).toBeUndefined();
  });
});

describe('bundleMeasured', () => {
  it.each([
    ['the same tree', { commit: 'c2', tree: 't1' }, false, true],
    ['another tree', { commit: 'c1', tree: 't2' }, false, false],
    ['history at the same commit', { commit: 'c1', tree: 't2' }, true, true],
    ['history at another commit', { commit: 'c2', tree: 't1' }, true, false],
  ])('%s', (_, at, history, measured) => {
    expect(bundleMeasured(manifest, at, history)).toBe(measured);
  });
});
