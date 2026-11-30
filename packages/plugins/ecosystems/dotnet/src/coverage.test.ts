import { matchesGlob } from 'node:path';
import type { FileSystem, RepoFacts } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { coverletCoverageCommand } from './coverage.ts';

const facts: RepoFacts = {
  languages: ['csharp'],
  packageManagers: ['nuget'],
  testRunners: [],
  ci: [],
};

function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) => Object.keys(files).filter((path) => matchesGlob(path, pattern)),
  };
}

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
