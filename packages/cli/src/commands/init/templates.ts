import type { Module, RepoFacts } from '@tolva/core';
import { aspects } from '@tolva/core';

export function configTemplate(modules: Module[], facts: RepoFacts): string {
  const applicable = modules.filter((module) => module.appliesTo(facts)).map((module) => module.id);
  return [
    '# tolva configuration: https://github.com/tolva-dev/tolva',
    `# Modules that apply to this repository: ${applicable.join(', ') || 'none'}`,
    '# Disable a module with `<id>: false`.',
    'modules: {}',
    '',
  ].join('\n');
}

export function purposeTemplate(readme: string | undefined): string {
  const summary =
    firstParagraph(readme) ??
    'What this repository is for and who it is for, in one or two sentences.';
  return [
    '# Purpose',
    '',
    summary,
    '',
    '## Users and use',
    '',
    'Who uses this repository and how.',
    '',
    '## Qualities',
    '',
    '<!-- Weights: critical, high, normal, low. They set how much each quality may dip. -->',
    '',
    ...aspects.map((aspect) => `- ${aspect}: normal`),
    '',
    '## Non-goals',
    '',
    'What this repository deliberately does not do.',
    '',
  ].join('\n');
}

function firstParagraph(readme: string | undefined): string | undefined {
  const paragraphs = (readme ?? '').split(/\n\s*\n/).map((block) => block.trim());
  return paragraphs
    .find((block) => block && !/^(#|!\[|\[!|<|```|-|\*|\|)/.test(block))
    ?.replace(/\s+/g, ' ');
}
