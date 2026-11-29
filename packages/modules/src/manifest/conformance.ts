import { outputOf, type Rule } from '@tolva/core';
import { signalOf } from '../shared/signal.ts';
import { manifestFiles, type ManifestFiles, type PackageManifest } from './files.ts';

const linterConfigs: Record<string, string[]> = {
  javascript: ['eslint.config.', '.eslintrc', 'biome.json', '.oxlintrc.json', 'deno.json'],
  ruby: ['.rubocop.yml', '.standard.yml'],
  python: ['ruff.toml', '.ruff.toml', '.flake8', '.pylintrc'],
  go: ['.golangci.'],
};

export const noLinter: Rule = {
  id: 'manifest/no-linter',
  summary: 'Languages in the repository without a linter configuration',
  aspect: 'maintainability',
  severity: 'low',
  uses: [manifestFiles.id],
  edits: [
    'eslint.config.*',
    'biome.json',
    'biome.jsonc',
    '.rubocop.yml',
    'ruff.toml',
    'pyproject.toml',
    '.golangci.yml',
    'package.json',
    '.github/workflows/*',
  ],
  brief:
    'Add the ecosystem’s standard linter with its recommended configuration, a script to run it, and a CI step. Disable rules the existing code breaks widely instead of rewriting code in this change.',
  detect: (input) => {
    const files = outputOf(input, manifestFiles);
    return input.facts.languages
      .map((language) => (language === 'typescript' ? 'javascript' : language))
      .filter(
        (language, index, all) =>
          all.indexOf(language) === index &&
          language in linterConfigs &&
          !hasLinter(language, files),
      )
      .map((language) =>
        signalOf(noLinter, 'manifest', {
          target: { kind: 'language', id: language },
          location: null,
          message: `No linter is configured for ${language}`,
          value: { language },
          key: [language],
          fixable: 'agent',
        }),
      );
  },
};

export const noTestScript: Rule = {
  id: 'manifest/no-test-script',
  summary: 'JavaScript repositories where no package.json has a working test script',
  aspect: 'reliability',
  severity: 'medium',
  uses: [manifestFiles.id],
  edits: [
    'package.json',
    'vitest.config.*',
    'jest.config.*',
    '.github/workflows/*',
    ...['**/*.test.*', '**/*.spec.*', '**/test/**', '**/tests/**', '**/spec/**'],
  ],
  brief:
    'Add a test script that runs the repository’s tests with the test runner it already uses, or set up the ecosystem’s standard runner with one test for existing behavior, and run it in CI.',
  detect: (input) => {
    const { packages } = outputOf(input, manifestFiles);
    if (!packages.some((pkg) => pkg.path === 'package.json') || packages.some(hasTestScript))
      return [];
    const spec = {
      target: { kind: 'file', id: 'package.json' },
      location: { path: 'package.json', startLine: 1 },
      message: 'No test script',
      key: [],
      fixable: 'agent' as const,
    };
    return [signalOf(noTestScript, 'manifest', spec)];
  },
};

function hasLinter(
  language: string,
  { linterFiles, packages, pythonConfig }: ManifestFiles,
): boolean {
  const prefixes = linterConfigs[language] ?? [];
  if (linterFiles.some((file) => prefixes.some((prefix) => file.startsWith(prefix)))) return true;
  if (language === 'python')
    return ['[tool.ruff', '[tool.pylint', '[flake8]'].some((section) =>
      pythonConfig.includes(section),
    );
  const manifest = packages.find((pkg) => pkg.path === 'package.json')?.manifest;
  return language === 'javascript' && manifest !== undefined && 'eslintConfig' in manifest;
}

function hasTestScript({ manifest }: PackageManifest): boolean {
  const test = (manifest.scripts as Record<string, unknown> | undefined)?.test;
  return typeof test === 'string' && !test.includes('no test specified');
}
