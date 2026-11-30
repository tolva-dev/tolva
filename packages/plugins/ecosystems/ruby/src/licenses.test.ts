import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { gemMetadata, licenseListing } from './licenses.ts';

/** Recorded from the listing step after `bundle install` into vendor/bundle (Bundler 4.0.16). */
const recorded = readFileSync(new URL('./gem-metadata.fixture.yml', import.meta.url), 'utf8');

const specification = (fields: string) =>
  `--- !ruby/object:Gem::Specification\nname: a\nversion: !ruby/object:Gem::Version\n  version: 1.0.0\n${fields}`;

describe('gem metadata format', () => {
  it('reads one component per installed gem with the licenses its specification lists', () => {
    const components = gemMetadata.parse(recorded);
    expect(components.map((each) => [each.purl, each.licenses])).toEqual([
      ['pkg:gem/concurrent-ruby@1.3.8', ['MIT']],
      ['pkg:gem/json@3.2.0', ['Ruby']],
      ['pkg:gem/nokogiri@1.19.7?platform=x86_64-linux-gnu', ['MIT']],
      ['pkg:gem/racc@1.8.1', ['Ruby', 'BSD-2-Clause']],
      ['pkg:gem/rack@3.2.9', ['MIT']],
    ]);
    expect(components[2]).toMatchObject({ name: 'nokogiri', version: '1.19.7' });
  });

  it.each([
    ['no licenses as none', 'licenses: []\n', []],
    ['a missing licenses field as none', 'platform: ruby\n', []],
    ['each license as an alternative', 'licenses:\n- MIT\n- Ruby\n', ['MIT', 'Ruby']],
  ])('reads %s', (_case, fields, licenses) => {
    expect(gemMetadata.parse(specification(fields))[0]?.licenses).toEqual(licenses);
  });

  it.each([
    ['the recorded listing', recorded, true],
    ['another YAML document', 'name: a\n', false],
    ['JSON', '{"modules":[],"licenseFiles":[]}', false],
  ])('recognizes %s', (_case, text, expected) => {
    expect(gemMetadata.sniff('licenses.yml', text)).toBe(expected);
  });
});

describe('licenseListing', () => {
  it('copies the specifications out of the cached gems without running Ruby', () => {
    const { steps, path } = licenseListing();
    expect(path).toBe('reports/licenses.yml');
    expect(steps.join('\n')).toContain('tar -xOf "$gem" metadata.gz | gzip -dc');
    expect(steps.join('\n')).not.toMatch(/^\s+(ruby|bundle|gem) /m);
  });
});
