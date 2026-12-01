import { investigationSection } from './body.ts';
import type { InitInvestigation, InitUpdate } from './render.ts';

/** The pull request body of `repo:init --update`: what changed in the recorded setup and why. */
export function updateBody(update: InitUpdate, investigation?: InitInvestigation): string {
  return [
    'Refreshes the setup tolva recorded for this repository.',
    '',
    ...runtimeSection(update.added),
    ...knowledgeSection(update.knowledge),
    ...investigationSection(investigation),
  ].join('\n');
}

function runtimeSection(added: readonly string[]): string[] {
  if (added.length === 0) return [];
  return [
    '## Added to the runtime suggestion',
    '',
    ...added.map((name) => `- \`${name}\``),
    '',
    'Only the commented-out `verify.runtime` block of `.tolva/config.yml` changed:',
    'every line you uncommented is kept as it was, and what it enables is not suggested again. The',
    "new entries stay commented out because enabling them runs the repository's own code on the",
    'machine or CI that verifies; read them before uncommenting any.',
    '',
  ];
}

function knowledgeSection(knowledge: InitUpdate['knowledge']): string[] {
  if (knowledge?.kind === 'created')
    return [
      '## Knowledge',
      '',
      knowledgeNote,
      'This adds `.tolva/knowledge.md`; edit it freely.',
      '',
    ];
  if (knowledge?.kind !== 'refreshed') return [];
  const sections = knowledge.sections.map((name) => `\`${name}\``).join(', ');
  return [
    '## Knowledge',
    '',
    knowledgeNote,
    `Only the ${sections} part(s) between the \`tolva:knowledge\` markers of \`.tolva/knowledge.md\``,
    'changed; text outside the markers is yours and stays as it was.',
    '',
  ];
}

const knowledgeNote = 'Agents read `.tolva/knowledge.md` from the default branch with every task.';
