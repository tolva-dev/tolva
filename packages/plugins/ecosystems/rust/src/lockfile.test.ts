import { describe, expect, it } from 'vitest';
import { cargoPackages } from './lockfile.ts';

describe('Cargo lockfiles', () => {
  it('reads Cargo.lock packages', () => {
    const cargo =
      '# auto\nversion = 4\n\n[[package]]\nname = "syn"\nversion = "2.0.1"\n\n[[package]]\nname = "syn"\nversion = "2.0.87"\nsource = "registry"\n\n[[package]]\nname = "syn"\nversion = "1.0.109"\n';
    expect(cargoPackages(cargo)).toEqual([
      { name: 'syn', version: '2.0.1' },
      { name: 'syn', version: '2.0.87' },
      { name: 'syn', version: '1.0.109' },
    ]);
  });
});
