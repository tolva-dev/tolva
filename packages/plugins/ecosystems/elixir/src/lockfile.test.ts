import { describe, expect, it } from 'vitest';
import { mixPackages } from './lockfile.ts';

describe('mixPackages', () => {
  it('reads Hex packages and skips git deps', () => {
    const lock = [
      '%{',
      '  "jason": {:hex, :jason, "1.4.4", "b9226785", [:mix], [{:decimal, "~> 1.0 or ~> 2.0", [hex: :decimal, repo: "hexpm", optional: true]}], "hexpm", "c5eb0cab"},',
      '  "my_fork": {:git, "https://github.com/me/my_fork.git", "0a1b2c3d", []},',
      '  "plug_crypto": {:hex, :plug_crypto, "2.1.0", "f44309c2", [:mix], [], "hexpm", "6d1e2d33"},',
      '}',
    ].join('\n');
    expect(mixPackages(lock)).toEqual([
      { name: 'jason', version: '1.4.4' },
      { name: 'plug_crypto', version: '2.1.0' },
    ]);
  });
});
