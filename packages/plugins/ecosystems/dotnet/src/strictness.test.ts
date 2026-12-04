import { describe, expect, it } from 'vitest';
import { providerOutput } from '@tolva/plugin/testing';
import { msbuildStrictness } from './strictness.ts';

const project = (properties: string) =>
  `<Project Sdk="Microsoft.NET.Sdk">\n  <PropertyGroup>\n${properties}\n  </PropertyGroup>\n</Project>`;
const settings = async (files: Record<string, string>) =>
  (await providerOutput(msbuildStrictness, files)).map((s) => [s.path, s.setting, s.line]);

describe('msbuild strictness', () => {
  it('reports each project without nullable reference types or warnings as errors', async () => {
    const files = { 'src/App/App.csproj': project('<TargetFramework>net8.0</TargetFramework>') };
    expect(await settings(files)).toEqual([
      ['src/App/App.csproj', 'Nullable', 1],
      ['src/App/App.csproj', 'TreatWarningsAsErrors', 1],
    ]);
  });

  it('reads the nearest Directory.Build file, which the project overrides', async () => {
    const files = {
      'Directory.Build.props': project(
        '<Nullable>enable</Nullable><TreatWarningsAsErrors>true</TreatWarningsAsErrors>',
      ),
      'src/Directory.Build.props': project('<TargetFramework>net9.0</TargetFramework>'),
      'src/A/A.csproj': project(''),
      'src/B/B.csproj': project('    <Nullable>disable</Nullable>'),
    };
    expect(await settings(files)).toEqual([['src/B/B.csproj', 'Nullable', 3]]);
  });

  it.each([
    ['.NET Framework', '<TargetFramework>net48</TargetFramework>', ['TreatWarningsAsErrors']],
    [
      'old language',
      '<TargetFramework>net8.0</TargetFramework><LangVersion>7.3</LangVersion>',
      ['TreatWarningsAsErrors'],
    ],
    [
      'newer language',
      '<TargetFramework>net48</TargetFramework><LangVersion>latest</LangVersion>',
      ['Nullable', 'TreatWarningsAsErrors'],
    ],
    [
      'multi-target',
      '<TargetFrameworks>net48;net8.0</TargetFrameworks>',
      ['Nullable', 'TreatWarningsAsErrors'],
    ],
    [
      'annotations only',
      '<TargetFramework>net8.0</TargetFramework><Nullable>annotations</Nullable>',
      ['Nullable', 'TreatWarningsAsErrors'],
    ],
    [
      'property values',
      '<TargetFramework>net8.0</TargetFramework><Nullable>$(N)</Nullable><TreatWarningsAsErrors>$(W)</TreatWarningsAsErrors>',
      [],
    ],
  ])('%s', async (_, properties, expected) => {
    const output = await providerOutput(msbuildStrictness, { 'A.csproj': project(properties) });
    expect(output.map((s) => s.setting)).toEqual(expected);
  });

  it('skips projects that are not SDK-style', async () => {
    expect(await settings({ 'Old.csproj': '<Project ToolsVersion="15.0"></Project>' })).toEqual([]);
  });
});
