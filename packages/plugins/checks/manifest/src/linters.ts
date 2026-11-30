import { matchesGlob } from 'node:path';
import { outputOf, signalOf, type LinterSpec, type Rule } from '@tolva/core';
import { lintersOf, manifestFiles, type ManifestFiles } from './files.ts';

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
