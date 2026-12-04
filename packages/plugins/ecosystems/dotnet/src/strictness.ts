import type { ModuleRules, Provider, StrictSetting } from '@tolva/plugin';
import { lineOf, msbuildFiles, propertyOf, type MsbuildFile } from './msbuild-files.ts';

/** Target frameworks whose default C# version (8 or later) has nullable reference types. */
const nullableFrameworks = /^(?:net\d+\.|netcoreapp3|netstandard2\.1)/;
const nullableLanguage = /^(?:latest|preview|[89]|\d{2})/i;

/**
 * Per SDK-style C# project: `<Nullable>enable</Nullable>` where its target frameworks or
 * `LangVersion` have nullable reference types, and `<TreatWarningsAsErrors>true`, each set in the
 * project or a Directory.Build file above it. Values built from properties are unknown.
 */
export const msbuildStrictness: Provider<StrictSetting[]> = {
  id: 'msbuild-strictness',
  appliesTo: (facts) => facts.languages.includes('csharp'),
  async run({ fs }) {
    const files = await msbuildFiles(fs);
    return files
      .filter((file) => file.path.endsWith('.csproj') && /\bSdk=/.test(file.text))
      .flatMap((project) => [nullableOff(project, files), warningsOff(project, files)])
      .filter((setting) => setting !== undefined);
  },
};

/** The MSBuild provider feeds the `types` module's `types/strict-off`. */
export const typesRules: ModuleRules = {
  module: 'types',
  providers: [msbuildStrictness],
  rules: [],
  feeds: ['types/strict-off'],
};

function nullableOff(project: MsbuildFile, files: MsbuildFile[]): StrictSetting | undefined {
  if (!hasNullable(project, files)) return undefined;
  const value = propertyOf('Nullable', project, files);
  if (value?.includes('$') || value?.toLowerCase() === 'enable') return undefined;
  return off(project, 'Nullable', 'nullable reference types are not enabled');
}

function warningsOff(project: MsbuildFile, files: MsbuildFile[]): StrictSetting | undefined {
  const value = propertyOf('TreatWarningsAsErrors', project, files);
  if (value?.includes('$') || value?.toLowerCase() === 'true') return undefined;
  return off(project, 'TreatWarningsAsErrors', 'compiler warnings are not errors');
}

function hasNullable(project: MsbuildFile, files: MsbuildFile[]): boolean {
  const language = propertyOf('LangVersion', project, files) ?? 'default';
  if (language.toLowerCase() !== 'default') return nullableLanguage.test(language);
  const frameworks =
    propertyOf('TargetFrameworks', project, files) ?? propertyOf('TargetFramework', project, files);
  return (frameworks ?? '').split(';').some((each) => nullableFrameworks.test(each.trim()));
}

function off(project: MsbuildFile, setting: string, message: string): StrictSetting {
  return { path: project.path, line: lineOf(setting, project), setting, message };
}
