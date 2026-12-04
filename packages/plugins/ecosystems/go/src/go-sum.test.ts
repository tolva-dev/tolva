import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { compareGo, goSum, goSumPackages } from './go-sum.ts';

const goMod = [
  'module example.com/app',
  '',
  'go 1.22',
  '',
  'require github.com/a/one v1.2.0',
  '',
  'require (',
  '\tgithub.com/b/two v0.3.0 // indirect',
  '\tgithub.com/c/three v2.0.0+incompatible',
  '\texample.com/local v0.0.0',
  ')',
  '',
  'replace example.com/local => ../local',
].join('\n');

const sums = [
  'github.com/a/one v1.1.0/go.mod h1:x=',
  'github.com/a/one v1.2.0 h1:y=',
  'github.com/a/one v1.2.0/go.mod h1:z=',
  'github.com/a/one v1.10.0-rc.1 h1:p=',
  'github.com/b/two v0.3.0/go.mod h1:w=',
].join('\n');

describe('go.sum', () => {
  it('locks the highest version of each module it has the content of', () => {
    expect(goSumPackages(sums)).toEqual([{ name: 'github.com/a/one', version: 'v1.10.0-rc.1' }]);
  });

  it('expects go.sum when go.mod requires modules', async () => {
    expect(await goSum.expected?.(memoryFs({ 'go.mod': goMod }))).toEqual(['go.sum']);
    expect(await goSum.expected?.(memoryFs({ 'go.mod': 'module a\n\ngo 1.22\n' }))).toEqual([]);
  });

  it('names required modules without a go.mod checksum, skipping replaced ones', async () => {
    const fs = memoryFs({ 'go.mod': goMod });
    expect(await goSum.unlocked?.(sums, fs)).toEqual(['github.com/c/three']);
  });

  it.each([
    ['v1.2.0', 'v1.10.0', -1],
    ['v1.2.0', 'v1.2.0-rc.1', 1],
    ['v0.0.0-20240101-abc', 'v0.0.0-20230101-abc', 1],
    ['v2.0.0+incompatible', 'v2.0.0+incompatible', 0],
  ])('orders %s against %s', (a, b, sign) => {
    expect(Math.sign(compareGo(a, b))).toBe(sign);
  });
});
