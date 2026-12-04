import { describe, expect, it } from 'vitest';
import { memoryFs } from '@tolva/plugin/testing';
import { csharpLinter } from './linters.ts';

describe('csharp analyzer settings', () => {
  it.each([
    [{ '.editorconfig': '[*.cs]\ndotnet_diagnostic.CA1062.severity = warning' }, true],
    [{ 'Directory.Build.props': '<AnalysisLevel>latest-recommended</AnalysisLevel>' }, true],
    [{ 'A/A.csproj': '<EnforceCodeStyleInBuild>true</EnforceCodeStyleInBuild>' }, true],
    [{ 'Directory.Packages.props': '<PackageVersion Include="StyleCop.Analyzers" />' }, true],
    [{ '.editorconfig': '[*.cs]\nindent_size = 4', 'A.csproj': '<Project Sdk="x" />' }, false],
  ])('%j → %s', async (files, expected) => {
    expect(await csharpLinter.inline?.(memoryFs(files))).toBe(expected);
  });
});
