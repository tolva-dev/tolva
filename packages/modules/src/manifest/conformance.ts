import { matchesGlob } from 'node:path';
import { outputOf, type LinterSpec, type Rule } from '@tolva/core';
import { signalOf } from '../shared/signal.ts';
import { lintersOf, manifestFiles, type ManifestFiles, type PackageManifest } from './files.ts';

export const noLinter: Rule = {
  id: 'manifest/no-linter',
  summary: 'Languages in the repository without a linter configuration',
  aspect: 'maintainability',
  severity: 'low',
  uses: [manifestFiles.id],
  brief:
    'Add the ecosystem’s standard linter with its recommended configuration, a script to run it, and a CI step. Disable rules the existing code breaks widely instead of rewriting code in this change.',
  detect: (input) => {
    const files = outputOf(input, manifestFiles);
    const linters = lintersOf(input.ecosystems);
    return input.facts.languages
      .map((language) => linterFor(linters, language))
      .filter(
        (linter, index, all): linter is LinterSpec => !!linter && all.indexOf(linter) === index,
      )
      .filter((linter) => !hasLinter(linter, files))
      .map(({ language }) =>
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

/** The linter for a language fact: its own, or one that covers it, as JavaScript's covers TypeScript. */
function linterFor(linters: LinterSpec[], language: string): LinterSpec | undefined {
  return linters.find(
    (linter) => linter.language === language || linter.covers?.includes(language),
  );
}

function hasLinter(linter: LinterSpec, { linterFiles, inlineLinters }: ManifestFiles): boolean {
  const configured = (file: string) => linter.configs.some((glob) => matchesGlob(file, glob));
  return linterFiles.some(configured) || inlineLinters.includes(linter.language);
}

function hasTestScript({ manifest }: PackageManifest): boolean {
  const test = (manifest.scripts as Record<string, unknown> | undefined)?.test;
  return typeof test === 'string' && !test.includes('no test specified');
}
