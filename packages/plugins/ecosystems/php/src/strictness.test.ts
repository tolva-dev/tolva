import { describe, expect, it } from 'vitest';
import { providerOutput } from '@tolva/plugin/testing';
import { phpCheckerLevel } from './strictness.ts';

const composer = (dev: Record<string, string> = {}) =>
  JSON.stringify({ require: { php: '^8.2' }, 'require-dev': dev });
const settings = async (files: Record<string, string>) =>
  (await providerOutput(phpCheckerLevel, files)).map((s) => [s.path, s.line, s.message]);

describe('php checker level', () => {
  it.each([
    [
      'PHPStan level 3',
      { 'phpstan.neon': 'parameters:\n  level: 3\n' },
      [['phpstan.neon', 2, 'PHPStan level 3 is below 5']],
    ],
    ['PHPStan level 5', { 'phpstan.neon.dist': 'parameters:\n  level: 5 # types\n' }, []],
    ['PHPStan max', { 'phpstan.neon': 'parameters:\n  level: max\n' }, []],
    ['PHPStan level elsewhere', { 'phpstan.neon': 'includes:\n  - base.neon\n' }, []],
    [
      'Psalm level 6',
      { 'psalm.xml': '<psalm\n  errorLevel="6"\n>' },
      [['psalm.xml', 2, 'Psalm errorLevel 6 is above 4']],
    ],
    ['Psalm level 2', { 'psalm.xml.dist': '<psalm errorLevel="2">' }, []],
    ['required checker', { 'composer.json': composer({ 'phpstan/phpstan': '^2' }) }, []],
    [
      'no checker',
      { 'composer.json': composer() },
      [['composer.json', undefined, 'no static type checker (PHPStan or Psalm) is configured']],
    ],
  ])('%s', async (_, files, expected) => {
    expect(await settings(files)).toEqual(expected);
  });
});
