import { describe, expect, it } from 'vitest';
import { cargoDeclared } from './declared.ts';
import { cratesReleaseHistory } from './release-history.ts';

const cargoLock = `version = 4

[[package]]
name = "app"
version = "0.1.0"
dependencies = [
 "core",
 "serde",
 "syn 2.0.1",
]

[[package]]
name = "core"
version = "0.1.0"
dependencies = [
 "anyhow",
]

[[package]]
name = "serde"
version = "1.0.200"
source = "registry+https://github.com/rust-lang/crates.io-index"
dependencies = [
 "syn 1.0.9",
]

[[package]]
name = "anyhow"
version = "1.0.80"
source = "registry+https://github.com/rust-lang/crates.io-index"

[[package]]
name = "syn"
version = "1.0.9"
source = "registry+https://github.com/rust-lang/crates.io-index"

[[package]]
name = "syn"
version = "2.0.1"
source = "registry+https://github.com/rust-lang/crates.io-index"
`;

describe('cargo declared packages', () => {
  it('reads what the workspace members depend on outside the workspace', () => {
    expect(cargoDeclared(cargoLock)).toEqual({
      direct: [
        { name: 'anyhow', version: '1.0.80' },
        { name: 'serde', version: '1.0.200' },
        { name: 'syn', version: '2.0.1' },
      ],
      workspace: ['app', 'core'],
    });
  });
});

describe('crates.io release history', () => {
  it('reads the creation time of every version and the latest stable one', () => {
    const body = {
      crate: { max_stable_version: '1.0.1' },
      versions: [
        { num: '1.0.1', created_at: '2026-02-01T00:00:00Z' },
        { num: '1.0.0', created_at: '2025-02-01T00:00:00Z' },
        { num: 3 },
      ],
    };
    expect(cratesReleaseHistory.read(body)).toEqual({
      latest: '1.0.1',
      dates: { '1.0.1': '2026-02-01T00:00:00Z', '1.0.0': '2025-02-01T00:00:00Z' },
    });
    expect(() => cratesReleaseHistory.read({})).toThrow('no versions');
  });
});
