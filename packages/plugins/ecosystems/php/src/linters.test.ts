import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { phpLinter } from './linters.ts';

describe('php linters required in composer.json', () => {
  it.each([
    [{ 'require-dev': { 'laravel/pint': '^1' } }, true],
    [{ 'require-dev': { 'vimeo/psalm': '^5' } }, true],
    [{ 'require-dev': { 'phpunit/phpunit': '^11' } }, false],
  ])('%j → %s', async (manifest, expected) => {
    const fs = memoryFs({ 'composer.json': JSON.stringify(manifest) });
    expect(await phpLinter.inline?.(fs)).toBe(expected);
  });

  it('reads no linter from a missing or broken composer.json', async () => {
    expect(await phpLinter.inline?.(memoryFs({ 'composer.json': '{' }))).toBe(false);
  });
});
