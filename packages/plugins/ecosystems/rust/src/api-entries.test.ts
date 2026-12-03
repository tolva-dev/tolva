import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { crateEntries } from './api-entries.ts';

describe('crateEntries', () => {
  it('takes the lib.rs of crates that can be published', async () => {
    const fs = memoryFs({
      'Cargo.toml': '[workspace]\nmembers = ["crates/*"]\n',
      'crates/a/Cargo.toml': '[package]\nname = "a"\n',
      'crates/b/Cargo.toml': '[package]\nname = "b"\npublish = false\n',
    });
    expect(await crateEntries(fs)).toEqual(['crates/a/src/lib.rs']);
  });
});
