import { describe, expect, it } from 'vitest';
import { osvScannerIgnores } from './osv-ignores.ts';

const entries = (content: string) => osvScannerIgnores.entries(content, 'osv-scanner.toml');

describe('osvScannerIgnores', () => {
  it('lists ignored vulnerabilities with their scope but not their reason', () => {
    const content = [
      '[[IgnoredVulns]]',
      'id = "GHSA-1"',
      'ignoreUntil = 2026-01-01',
      'reason = "no fix yet"',
    ].join('\n');
    expect(entries(content)).toEqual(['IgnoredVulns: id = "GHSA-1", ignoreUntil = 2026-01-01']);
  });

  it.each([
    ['ignore = true', ['PackageOverrides: ecosystem = "npm", ignore = true, name = "lib"']],
    [
      'vulnerability.ignore = true',
      ['PackageOverrides: ecosystem = "npm", name = "lib", vulnerability.ignore = true'],
    ],
    ['license.override = ["MIT"]', []],
  ])('lists a package override with %s', (line, expected) => {
    const content = ['[[PackageOverrides]]', 'name = "lib"', 'ecosystem = "npm"', line].join('\n');
    expect(entries(content)).toEqual(expected);
  });
});
