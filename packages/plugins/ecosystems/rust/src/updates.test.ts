import { recordedTools, tarGzOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import type { CrateVersion } from './crates.ts';
import { cargoUpdates } from './updates.ts';

/** `GET https://crates.io/api/v1/crates/itoa/<version>`, recorded 2026-11-30 and trimmed. */
const itoa: Record<'1.0.14' | '1.0.15', CrateVersion> = {
  '1.0.14': { version: { num: '1.0.14', yanked: false, rust_version: '1.36', crate_size: 11210 } },
  '1.0.15': { version: { num: '1.0.15', yanked: false, rust_version: '1.36', crate_size: 11231 } },
};
const api = (version: string) => `https://crates.io/api/v1/crates/itoa/${version}`;
const crate = (version: string) => `https://static.crates.io/crates/itoa/itoa-${version}.crate`;
const update = {
  ecosystem: 'cargo',
  name: 'itoa',
  from: '1.0.14',
  to: '1.0.15',
  path: 'Cargo.lock',
};

describe('cargoUpdates', () => {
  it('reads Cargo.lock package tables and searches paths by crate name', () => {
    const hunks = [[' name = "serde_json"', '-version = "1.0.139"', '+version = "1.0.140"']];
    const read = (path: string) => cargoUpdates.read({ path, added: [], removed: [], hunks });
    expect(read('crates/a/Cargo.lock').map(({ name, to }) => [name, to])).toEqual([
      ['serde_json', '1.0.140'],
    ]);
    expect(read('Cargo.toml')).toEqual([]);
    expect(cargoUpdates.references('tokio-util')).toEqual([
      'tokio_util::',
      'extern crate tokio_util',
    ]);
  });

  it('diffs the published crates without their versioned top directory', async () => {
    const tools = recordedTools({
      [api('1.0.14')]: itoa['1.0.14'],
      [api('1.0.15')]: {
        version: { ...itoa['1.0.15'].version, rust_version: '1.60', yanked: true },
      },
      [crate('1.0.14')]: tarGzOf({
        'itoa-1.0.14/src/lib.rs': 'fn a() {}\n',
        'itoa-1.0.14/build.rs': 'fn main() {}\n',
      }),
      [crate('1.0.15')]: tarGzOf({
        'itoa-1.0.15/src/lib.rs': 'fn b() {}\n',
        'itoa-1.0.15/build.rs': 'fn main() { x() }\n',
      }),
    });
    const facts = await cargoUpdates.upstream(update, tools);
    expect(facts.diff).toContain(
      'diff --git a/src/lib.rs b/src/lib.rs\n--- a/src/lib.rs\n+++ b/src/lib.rs',
    );
    expect(facts.notes).toEqual([
      'the new version is yanked',
      'minimum Rust version: 1.36 -> 1.60',
      'build.rs changes; it runs at build time',
    ]);
    expect(facts.findings).toEqual([]);
  });

  it('flags a new build script and still diffs when the metadata lookup fails', async () => {
    const tools = recordedTools({
      [crate('1.0.14')]: tarGzOf({ 'itoa-1.0.14/src/lib.rs': '' }),
      [crate('1.0.15')]: tarGzOf({
        'itoa-1.0.15/src/lib.rs': '',
        'itoa-1.0.15/build.rs': 'fn main() {}\n',
      }),
    });
    const facts = await cargoUpdates.upstream(update, tools);
    expect(facts.notes).toEqual(['crates.io version lookup failed']);
    expect(facts.findings.map((finding) => [finding.path, finding.title])).toEqual([
      ['upstream:itoa/build.rs', 'Adds a build script'],
    ]);
  });

  it('says the download failed', async () => {
    const facts = await cargoUpdates.upstream(
      update,
      recordedTools({ [api('1.0.15')]: itoa['1.0.15'] }),
    );
    expect(facts.diff).toBe(`crate download failed: GET ${crate('1.0.14')}: 404`);
  });
});
