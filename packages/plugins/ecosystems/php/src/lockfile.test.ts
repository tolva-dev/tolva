import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { composerLock } from './lockfile.ts';

const manifest = (type?: string) =>
  JSON.stringify({
    ...(type && { type }),
    require: { php: '^8.2', 'ext-json': '*', 'Monolog/Monolog': '^3.0', 'guzzlehttp/guzzle': '^7' },
    'require-dev': { 'phpunit/phpunit': '^11' },
  });

const lock = JSON.stringify({
  packages: [
    { name: 'monolog/monolog', version: '3.5.0' },
    { name: 'psr/log', version: 'v3.0.0' },
  ],
  'packages-dev': [{ name: 'phpunit/phpunit', version: '11.0.0' }],
});

describe('composer.lock', () => {
  it('reads the packages and dev packages, without the v of a tag', () => {
    expect(composerLock.parse?.(lock)).toEqual([
      { name: 'monolog/monolog', version: '3.5.0' },
      { name: 'psr/log', version: '3.0.0' },
      { name: 'phpunit/phpunit', version: '11.0.0' },
    ]);
  });

  it.each([
    ['project', ['composer.lock']],
    ['library', []],
    [undefined, []],
  ])('expects a lockfile for a %s', async (type, expected) => {
    expect(await composerLock.expected?.(memoryFs({ 'composer.json': manifest(type) }))).toEqual(
      expected,
    );
  });

  it('names required packages the lockfile does not lock, without platform packages', async () => {
    const fs = memoryFs({ 'composer.json': manifest('project') });
    expect(await composerLock.unlocked?.(lock, fs)).toEqual(['guzzlehttp/guzzle']);
  });
});
