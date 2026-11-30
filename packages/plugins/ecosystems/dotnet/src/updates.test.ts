import { recordedTools, zipOf } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { nupkgUrl, nuspecUrl, serilogNuspecs } from './nuget.fixtures.ts';
import { nugetUpdates } from './updates.ts';

const update = {
  ecosystem: 'nuget',
  name: 'Serilog',
  from: '4.0.0',
  to: '4.1.0',
  path: 'a.csproj',
};
const read = (path: string, file: { removed?: string[]; added?: string[]; hunks?: string[][] }) =>
  nugetUpdates
    .read({ path, removed: [], added: [], ...file })
    .map(({ name, from, to }) => [name, from, to]);
const nupkg = (version: string, extra: Record<string, string> = {}) =>
  zipOf({
    'Serilog.nuspec': serilogNuspecs[version as '4.0.0'],
    'lib/net8.0/Serilog.dll': `MZ ${version}`,
    'lib/net8.0/Serilog.xml': `<doc>${version}</doc>`,
    '.signature.p7s': version,
    [`package/services/metadata/core-properties/${version}.psmdcp`]: version,
    ...extra,
  });

describe('nugetUpdates.read', () => {
  it.each([
    ['src/App/App.csproj', '<PackageReference Include="Serilog" Version="4.0.0" />'],
    ['Directory.Packages.props', '<PackageVersion Include="Serilog" Version="4.0.0" />'],
    ['src/App/App.fsproj', '<PackageReference Update="Serilog" Version="[4.0.0]" />'],
  ])('reads a version element in %s', (path, removed) => {
    const added = removed.replace('4.0.0', '4.1.0');
    expect(read(path, { removed: [removed], added: [added] })).toEqual([
      ['Serilog', '4.0.0', '4.1.0'],
    ]);
  });

  it('skips property versions and files that are not MSBuild projects', () => {
    const property = ['<PackageReference Include="Serilog" Version="$(SerilogVersion)" />'];
    expect(read('App.csproj', { removed: property, added: property })).toEqual([]);
    const element = ['<PackageReference Include="Serilog" Version="4.0.0" />'];
    expect(read('README.md', { removed: element, added: element })).toEqual([]);
  });

  it('reads resolved versions in packages.lock.json by the package key before them', () => {
    const hunks = [
      [
        '     "net8.0": {',
        '       "Serilog": {',
        '         "type": "Direct",',
        '-        "requested": "[4.0.0, )",',
        '-        "resolved": "4.0.0",',
        '+        "requested": "[4.1.0, )",',
        '+        "resolved": "4.1.0",',
        '         "contentHash": "x",',
        '         "dependencies": {',
      ],
    ];
    expect(read('src/App/packages.lock.json', { hunks })).toEqual([['Serilog', '4.0.0', '4.1.0']]);
  });

  it('searches using directives', () => {
    expect(nugetUpdates.references('Serilog')).toEqual([
      'using Serilog;',
      'using Serilog.',
      'open Serilog',
    ]);
  });
});

describe('nugetUpdates.upstream', () => {
  it('diffs the nupkgs without signing noise or IntelliSense XML and links the source', async () => {
    const tools = recordedTools({
      [nuspecUrl('4.0.0')]: new TextEncoder().encode(serilogNuspecs['4.0.0']),
      [nuspecUrl('4.1.0')]: new TextEncoder().encode(serilogNuspecs['4.1.0']),
      [nupkgUrl('4.0.0')]: nupkg('4.0.0'),
      [nupkgUrl('4.1.0')]: nupkg('4.1.0'),
    });
    const facts = await nugetUpdates.upstream(update, tools);
    expect(facts.notes).toEqual([
      'source: https://github.com/serilog/serilog/compare/573a62874260d7a1708f620076b5469f69bc79b3...ebc3458a4d4c39d4e193a08573de1cb1c2c84441',
    ]);
    expect(facts.diff).toContain('+    <version>4.1.0</version>');
    expect(facts.diff).toContain('lib/net8.0/Serilog.dll');
    expect(facts.diff).not.toMatch(/Serilog\.xml|signature|psmdcp/);
    expect(facts.findings).toEqual([]);
  });

  it('flags added build targets, install scripts, and analyzers', async () => {
    const tools = recordedTools({
      [nupkgUrl('4.0.0')]: nupkg('4.0.0'),
      [nupkgUrl('4.1.0')]: nupkg('4.1.0', {
        'buildTransitive/Serilog.targets': '<Project />',
        'tools/init.ps1': 'iex x',
        'analyzers/dotnet/cs/Serilog.Analyzers.dll': 'MZ',
      }),
    });
    const facts = await nugetUpdates.upstream(update, tools);
    expect(facts.notes).toEqual(['nuspec lookup failed']);
    expect(facts.findings.map((finding) => finding.path)).toEqual([
      'upstream:Serilog/buildTransitive/Serilog.targets',
      'upstream:Serilog/tools/init.ps1',
      'upstream:Serilog/analyzers/dotnet/cs/Serilog.Analyzers.dll',
    ]);
  });

  it('says the download failed without failing the review', async () => {
    const facts = await nugetUpdates.upstream(update, recordedTools({}));
    expect(facts.diff).toMatch(/^nupkg download failed: GET https:\/\/api.nuget.org\/.*: 404/);
  });
});
