import { describe, expect, it } from 'vitest';
import { cargoVersion, withCargoVersion } from './release.ts';

const crate = '[package]\nname = "a"\nversion = "0.3.1"\n\n[dependencies]\nb = { version = "1" }\n';
const workspace = '[workspace]\nmembers = ["a"]\n\n[workspace.package]\nversion = "2.0.0"\n';

describe('Cargo.toml version', () => {
  it.each([
    [crate, '0.3.1'],
    [workspace, '2.0.0'],
    ['[package]\nname = "a"\nversion.workspace = true\n', undefined],
    ['[dependencies]\nversion = "1"\n', undefined],
  ])('reads %j as %s', (text, version) => {
    expect(cargoVersion(text)).toBe(version);
  });

  it('changes only the package version line', () => {
    expect(withCargoVersion(crate, '0.4.0')).toBe(crate.replace('0.3.1', '0.4.0'));
    expect(withCargoVersion(workspace, '2.1.0')).toBe(workspace.replace('2.0.0', '2.1.0'));
    expect(withCargoVersion('[dependencies]\nversion = "1"\n', '2.0.0')).toBeUndefined();
  });
});
