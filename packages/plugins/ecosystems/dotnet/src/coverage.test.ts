import type { RepoFacts } from '@tolva/plugin';
import { memoryFs } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { coverletCoverageCommand } from './coverage.ts';

const facts: RepoFacts = {
  languages: ['csharp'],
  packageManagers: ['nuget'],
  testRunners: [],
  ci: [],
};

const reference = (name: string) => `<PackageReference Include="${name}" Version="6.0.4" />`;

describe('coverlet coverage command', () => {
  it.each([
    ['a test project with coverlet.collector', reference('coverlet.collector'), true],
    ['coverlet.msbuild only', reference('coverlet.msbuild'), false],
  ])('applies to %s', async (_, project, applies) => {
    const fs = memoryFs({ 'tests/App.Tests/App.Tests.csproj': project });
    expect(await coverletCoverageCommand.applies(facts, fs)).toBe(applies);
  });

  it('collects Cobertura into the directory', () => {
    expect(coverletCoverageCommand.commands('/tmp/out', facts)).toEqual([
      {
        command: 'dotnet',
        args: ['test', '--collect:XPlat Code Coverage', '--results-directory', '/tmp/out'],
      },
    ]);
  });
});
