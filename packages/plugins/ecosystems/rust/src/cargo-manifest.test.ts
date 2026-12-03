import { describe, expect, it } from 'vitest';
import { recordedCargoManifests } from './cargo-machete.fixtures.ts';
import { crateLine, withoutCrate } from './cargo-manifest.ts';

const app = recordedCargoManifests['crates/app/Cargo.toml'];

describe('withoutCrate', () => {
  it.each([
    ['log', 'log = "0.4" # logging\n'],
    ['serde', 'serde = { workspace = true }\n'],
    ['tokio', 'tokio = { version = "1", features = [\n    "rt",\n    "macros",\n] }\n'],
    ['chrono', '[dependencies.chrono]\nversion = "0.4"\ndefault-features = false\n\n'],
  ])('removes %s and keeps every other line', (name, removed) => {
    expect(withoutCrate(app, name)).toBe(app.replace(removed, ''));
  });

  it.each([
    [
      'dotted keys',
      '[dependencies]\na = "1"\nb.workspace = true\nb.features = ["x"]\n',
      'b',
      '[dependencies]\na = "1"\n',
    ],
    ['a quoted key', '[dependencies]\n"b" = "1"\nc = "1"\n', 'b', '[dependencies]\nc = "1"\n'],
    [
      'a table at the end',
      '[dependencies]\na = "1"\n\n[dependencies.b]\nversion = "1"\n',
      'b',
      '[dependencies]\na = "1"\n',
    ],
    [
      'brackets inside strings',
      '[dependencies]\nb = { git = "x[" }\nc = "1"\n',
      'b',
      '[dependencies]\nc = "1"\n',
    ],
  ])('handles %s', (_, text, name, expected) => {
    expect(withoutCrate(text, name)).toBe(expected);
  });

  it.each([
    ['anyhow-x', app],
    ['tempfile', app],
    ['libc', recordedCargoManifests['crates/core/Cargo.toml']],
    ['a', '[package]\nname = "a"\n'],
  ])('is undefined when [dependencies] does not declare %s', (name, text) => {
    expect(withoutCrate(text, name)).toBeUndefined();
  });
});

describe('crateLine', () => {
  it.each([
    ['anyhow', 7],
    ['tokio', 10],
    ['chrono', 16],
    ['cc', undefined],
  ])('finds %s on line %s', (name, line) => {
    expect(crateLine(app, name)).toBe(line);
  });
});
