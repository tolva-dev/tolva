import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { cargoWorkspace } from './workspace.ts';

describe('cargoWorkspace', () => {
  it('reads the members with their dependencies, without the excluded ones', async () => {
    const fs = memoryFs({
      'Cargo.toml': '[workspace]\nmembers = [\n  "crates/*",\n]\nexclude = ["crates/old"]\n',
      'crates/core/Cargo.toml': '[package]\nname = "x-core"\n\n[dependencies]\nserde = "1"\n',
      'crates/cli/Cargo.toml': [
        '[package]',
        'name = "x-cli"',
        '[dependencies]',
        'x-core = { path = "../core" }',
        '[dev-dependencies]',
        'insta = "1"',
        '[build-dependencies.cc]',
        'version = "1"',
      ].join('\n'),
      'crates/old/Cargo.toml': '[package]\nname = "old"\n',
    });
    expect(await cargoWorkspace(fs)).toEqual([
      { name: 'x-cli', path: 'crates/cli', dependsOn: ['cc', 'insta', 'x-core'] },
      { name: 'x-core', path: 'crates/core', dependsOn: ['serde'] },
    ]);
  });

  it.each([
    { files: {} },
    { files: { 'Cargo.toml': '[package]\nname = "single"\n' } },
    { files: { 'Cargo.toml': '[workspace\nmembers = [' } },
  ])('finds nothing without a workspace: $files', async ({ files }) => {
    expect(await cargoWorkspace(memoryFs(files))).toEqual([]);
  });

  it('names a member without a package name by its path', async () => {
    const fs = memoryFs({ 'Cargo.toml': '[workspace]\nmembers = ["a"]\n', 'a/Cargo.toml': '' });
    expect(await cargoWorkspace(fs)).toEqual([{ name: 'a', path: 'a', dependsOn: [] }]);
  });
});
