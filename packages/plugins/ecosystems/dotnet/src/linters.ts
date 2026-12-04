import type { FileSystem, LinterSpec } from '@tolva/plugin';
import { msbuildFiles } from './msbuild-files.ts';

const analyzerSettings = new RegExp(
  [
    String.raw`<AnalysisLevel\b`,
    String.raw`<AnalysisMode\b`,
    String.raw`<EnforceCodeStyleInBuild>\s*true`,
    String.raw`<CodeAnalysisRuleSet>`,
    String.raw`Include="[^"]*(?:Analyzers?|StyleCop)[^"]*"`,
  ].join('|'),
  'i',
);

/**
 * Roslyn analyzers configured beyond the SDK defaults: rule severities in .editorconfig or a
 * global config, a rule set, StyleCop settings, CSharpier, or MSBuild analysis settings and analyzer
 * packages in the projects and Directory files; FSharpLint and Fantomas for F#, which shares the fact.
 */
export const csharpLinter: LinterSpec = {
  language: 'csharp',
  configs: [
    '.globalconfig',
    '*.globalconfig',
    '*.ruleset',
    'stylecop.json',
    '.csharpierrc',
    '.csharpierrc.*',
    'fsharplint.json',
    '.fantomasrc',
  ],
  inline: async (fs) => (await editorconfigRules(fs)) || (await msbuildAnalyzers(fs)),
};

async function editorconfigRules(fs: FileSystem): Promise<boolean> {
  return /dotnet_(?:analyzer_)?diagnostic\./.test((await fs.read('.editorconfig')) ?? '');
}

async function msbuildAnalyzers(fs: FileSystem): Promise<boolean> {
  return (await msbuildFiles(fs)).some((file) => analyzerSettings.test(file.text));
}
