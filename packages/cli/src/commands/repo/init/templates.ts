import type { Ecosystem, Module, RepoFacts } from '@tolva/core';
import { aspects } from '@tolva/core';

export function configTemplate(
  modules: Module[],
  facts: RepoFacts,
  ecosystems: readonly Ecosystem[],
  runtime: string[] = [],
): string {
  const applicable = modules
    .filter((module) => module.appliesTo(facts, ecosystems))
    .map((module) => module.id);
  return [
    '# tolva configuration: https://github.com/tolva-dev/tolva',
    `# Modules that apply to this repository: ${applicable.join(', ') || 'none'}`,
    '# Disable a module with `<id>: false`.',
    'modules: {}',
    ...runtime,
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

export interface PurposeDraft {
  summary: string;
  users: string;
  qualities: Record<string, string>;
  nonGoals: string;
}

export function purposeMarkdown({ summary, users, qualities, nonGoals }: PurposeDraft): string {
  const weights = aspects.map((aspect) => `- ${aspect}: ${qualities[aspect] ?? 'normal'}`);
  return [
    '# Purpose',
    '',
    summary,
    '',
    '## Users and use',
    '',
    users,
    '',
    '## Qualities',
    '',
    ...weights,
    '',
    '## Non-goals',
    '',
    nonGoals,
    '',
  ].join('\n');
}

export interface FeatureDraft {
  id: string;
  status: string;
  title: string;
  description: string;
  claims: string[];
}

export function featureMarkdown({ id, status, title, description, claims }: FeatureDraft): string {
  const lines = claims.map((claim) => `- ${claim}`);
  return [
    '---',
    `id: ${id}`,
    `status: ${status}`,
    '---',
    `# ${title}`,
    '',
    description,
    '',
    '## Claims',
    '',
    ...lines,
    '',
  ].join('\n');
}
