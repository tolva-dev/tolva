import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { packagesLock } from './lockfile.ts';

const project = (setting = '') =>
  [
    '<Project Sdk="Microsoft.NET.Sdk">',
    `  <PropertyGroup>${setting}</PropertyGroup>`,
    '  <ItemGroup>',
    '    <PackageReference Include="Newtonsoft.Json" Version="13.0.3" />',
    '    <PackageReference Include="Serilog" Version="3.1.1" />',
    '  </ItemGroup>',
    '</Project>',
  ].join('\n');

const on = '<RestorePackagesWithLockFile>true</RestorePackagesWithLockFile>';
const off = '<RestorePackagesWithLockFile>false</RestorePackagesWithLockFile>';

const lock = JSON.stringify({
  version: 1,
  dependencies: {
    'net8.0': {
      'newtonsoft.json': { type: 'Direct', requested: '[13.0.3, )', resolved: '13.0.3' },
      'System.Memory': { type: 'Transitive', resolved: '4.5.5' },
      Lib: { type: 'Project' },
    },
    'net6.0': { 'System.Memory': { type: 'Transitive', resolved: '4.5.4' } },
  },
});

describe('packages.lock.json', () => {
  it('reads the packages of each target framework, without projects', () => {
    expect(packagesLock.parse?.(lock)).toEqual([
      { name: 'newtonsoft.json', version: '13.0.3', environment: 'net8.0' },
      { name: 'System.Memory', version: '4.5.5', environment: 'net8.0' },
      { name: 'System.Memory', version: '4.5.4', environment: 'net6.0' },
    ]);
  });

  it('expects a lockfile beside each project that turns lockfiles on', async () => {
    const fs = memoryFs({
      'App.csproj': project(on),
      'Directory.Build.props': `<Project><PropertyGroup>${on}</PropertyGroup></Project>`,
      'src/Lib/Lib.csproj': project(),
      'src/Tool/Tool.fsproj': project(off),
    });
    expect(await packagesLock.expected?.(fs)).toEqual([
      'packages.lock.json',
      'src/Lib/packages.lock.json',
    ]);
    expect(await packagesLock.expected?.(memoryFs({ 'App.csproj': project() }))).toEqual([]);
  });

  it('names package references of the root projects the lockfile does not lock directly', async () => {
    const fs = memoryFs({ 'App.csproj': project(on) });
    expect(await packagesLock.unlocked?.(lock, fs)).toEqual(['Serilog']);
  });
});
