import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { goModuleLicenses, licenseListing } from './licenses.ts';

/** Recorded from the listing step (go 1.27.1, jq 1.7) in a module with six direct requirements, trimmed. */
const recorded = readFileSync(
  new URL('./go-module-licenses.fixture.json', import.meta.url),
  'utf8',
);

const mit = [
  'Permission is hereby granted, free of charge, to any person obtaining a copy',
  'The above copyright notice and this permission notice shall be included',
].join('\n');
const dir = '/home/runner/go/pkg/mod/example.com/a@v1.0.0';
const listing = (files: [string, string][], module: object = {}) =>
  JSON.stringify({
    modules: [{ Path: 'example.com/a', Version: 'v1.0.0', Dir: dir, ...module }],
    licenseFiles: files.map(([name, text]) => ({ File: `${dir}/${name}`, Text: text })),
  });

describe('go module licenses format', () => {
  it('reads one component per module with the license its files hold', () => {
    const components = goModuleLicenses.parse(recorded);
    expect(components.map((each) => [each.name, each.licenses])).toEqual([
      ['github.com/google/uuid', ['BSD-3-Clause']],
      ['github.com/hashicorp/go-multierror', ['MPL-2.0']],
      ['github.com/spf13/cobra', ['Apache-2.0']],
      ['github.com/stretchr/testify', ['MIT']],
      ['gopkg.in/yaml.v3', ['Apache-2.0 AND MIT']],
      ['github.com/spf13/pflag', ['BSD-3-Clause']],
    ]);
    expect(components[0]?.purl).toBe('pkg:golang/github.com/google/uuid@v1.6.0');
  });

  it.each([
    ['no license file as none', [], []],
    ['a text tolva does not recognize as none', [['LICENSE', 'All rights reserved.']], []],
    [
      'one unrecognized file of several as none',
      [
        ['LICENSE', mit],
        ['COPYING', 'Custom'],
      ],
      [],
    ],
    [
      'several files as all of them',
      [
        ['LICENSE-MIT', mit],
        ['LICENSE-APACHE', 'Apache License\nVersion 2.0, January 2004'],
      ],
      ['MIT AND Apache-2.0'],
    ],
    [
      'the same license twice once',
      [
        ['LICENSE', mit],
        ['LICENSE.txt', mit],
      ],
      ['MIT'],
    ],
  ] as [string, [string, string][], string[]][])('reads %s', (_case, files, licenses) => {
    expect(goModuleLicenses.parse(listing(files))[0]?.licenses).toEqual(licenses);
  });

  it('leaves out a module that failed to download', () => {
    expect(goModuleLicenses.parse(listing([], { Dir: undefined, Error: 'not found' }))).toEqual([]);
  });

  it.each([
    ['the recorded listing', recorded, true],
    ['cargo metadata', '{"packages":[],"workspace_members":[]}', false],
    ['text', 'not json', false],
  ])('recognizes %s: %s', (_case, text, expected) => {
    expect(goModuleLicenses.sniff('licenses.json', text)).toBe(expected);
  });
});

describe('licenseListing', () => {
  it('downloads the modules without building them and lists their license files', () => {
    const { steps, path } = licenseListing();
    expect(path).toBe('reports/licenses.json');
    expect(steps.join('\n')).toContain('go mod download -json > reports/go-modules.json');
    expect(steps.join('\n')).not.toMatch(/go (list|build|run)/);
  });
});
