import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cargoMetadata, licenseListing } from './licenses.ts';

/** Recorded from `cargo metadata --format-version 1 --locked` (cargo 1.100) in a binary crate, trimmed. */
const recorded = readFileSync(new URL('./cargo-metadata.fixture.json', import.meta.url), 'utf8');

const metadata = (packages: object[]) =>
  JSON.stringify({ packages, workspace_members: [], version: 1 });

describe('cargo metadata format', () => {
  it('reads one component per locked package, leaving out the workspace', () => {
    const components = cargoMetadata.parse(recorded);
    expect(components).toHaveLength(8);
    expect(components.map((each) => each.name)).not.toContain('steamfetch');
    expect(components).toContainEqual({
      name: 'ring',
      version: '0.17.14',
      purl: 'pkg:cargo/ring@0.17.14',
      licenses: ['Apache-2.0 AND ISC'],
    });
  });

  it.each([
    ['an SPDX expression as is', '0BSD OR MIT OR Apache-2.0', ['0BSD OR MIT OR Apache-2.0']],
    ['the deprecated slash as OR', 'MIT/Apache-2.0', ['MIT OR Apache-2.0']],
    ['a spaced slash as OR', 'MIT / Apache-2.0', ['MIT OR Apache-2.0']],
    ['a license file only as none', null, []],
  ])('reads %s', (_case, license, licenses) => {
    const text = metadata([{ name: 'a', version: '1.0.0', license, source: 'registry+x' }]);
    expect(cargoMetadata.parse(text)).toEqual([
      { name: 'a', version: '1.0.0', purl: 'pkg:cargo/a@1.0.0', licenses },
    ]);
  });

  it.each([
    ['the recorded metadata', recorded, true],
    ['a pnpm listing', '{"MIT":[{"name":"a","versions":["1.0.0"]}]}', false],
    ['a CycloneDX document', '{"bomFormat":"CycloneDX","components":[]}', false],
    ['text', 'not json', false],
  ])('recognizes %s: %s', (_case, text, expected) => {
    expect(cargoMetadata.sniff('licenses.json', text)).toBe(expected);
  });
});

describe('licenseListing', () => {
  it('lists the locked packages with cargo metadata', () => {
    const listing = licenseListing();
    expect(listing.path).toBe('reports/licenses.json');
    expect(listing.steps.join('\n')).toContain(
      'cargo metadata --format-version 1 --locked > reports/licenses.json',
    );
  });
});
