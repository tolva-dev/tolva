import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { RepoFacts } from '@tolva/plugin';
import { licenseListing, pnpmLicenses } from './licenses.ts';

const facts = (packageManagers: string[]): RepoFacts => ({
  languages: ['javascript'],
  packageManagers,
  testRunners: [],
  ci: [],
});

/** Recorded from `pnpm licenses list --json` (pnpm 12) in this repository, trimmed. */
const recorded = readFileSync(new URL('./pnpm-licenses.fixture.json', import.meta.url), 'utf8');

describe('pnpm licenses format', () => {
  it('reads one component per installed version with the license it is listed under', () => {
    const components = pnpmLicenses.parse(recorded);
    expect(components).toHaveLength(11);
    expect(components).toContainEqual({
      name: '@babel/parser',
      version: '7.29.15',
      purl: 'pkg:npm/%40babel/parser@7.29.15',
      licenses: ['MIT'],
    });
    expect(
      components.filter((each) => each.name === 'hookified').map((each) => each.version),
    ).toEqual(['1.15.1', '2.2.0']);
  });

  it.each([
    ['Unknown licenses as none', { Unknown: [{ name: 'a', versions: ['1.0.0'] }] }, []],
    ['the single version older pnpm writes', { ISC: [{ name: 'a', version: '1.0.0' }] }, ['ISC']],
  ])('reads %s', (_case, listing, licenses) => {
    expect(pnpmLicenses.parse(JSON.stringify(listing))).toEqual([
      { name: 'a', version: '1.0.0', purl: 'pkg:npm/a@1.0.0', licenses },
    ]);
  });

  it.each([
    ['the recorded listing', recorded, true],
    ['a CycloneDX document', '{"bomFormat":"CycloneDX","components":[]}', false],
    ['an array', '[]', false],
    ['other JSON', '{"MIT":"x"}', false],
    ['text', 'not json', false],
  ])('recognizes %s: %s', (_case, text, expected) => {
    expect(pnpmLicenses.sniff('licenses.json', text)).toBe(expected);
  });
});

describe('licenseListing', () => {
  it('lists the licenses of pnpm projects only', () => {
    const pnpm = licenseListing(facts(['pnpm']));
    expect(pnpm?.path).toBe('reports/licenses.json');
    expect(pnpm?.steps.join('\n')).toContain(
      'pnpm licenses list --json --recursive > reports/licenses.json',
    );
    expect(licenseListing(facts(['npm']))).toBeUndefined();
  });
});
