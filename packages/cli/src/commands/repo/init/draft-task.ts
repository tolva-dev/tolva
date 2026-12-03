import { buildTask, type AgentTask } from '@tolva/agents';
import { aspects } from '@tolva/core';

/** The `draft-model` task for the repository checked out at the current directory. */
export function draftTask(
  context: { repository: string; head: string },
  budget: AgentTask['budget'] = {},
) {
  return buildTask('draft-model', {
    budget,
    goal: "Draft this repository's purpose and features for its maintainer to correct.",
    instructions: draftPrompt(),
    context,
  });
}

function draftPrompt(): string {
  return [
    'Read this repository (the current directory) and draft three things for its maintainer to correct.',
    '',
    '1. `result.purpose`: a one or two sentence summary of what it is for and who it is for; who uses',
    '   it and how; a weight for every quality; and what it deliberately does not do. Qualities:',
    `   ${aspects.join(', ')}.`,
    '   Weights: critical (must never get worse), high, normal, low (measured, rarely acted on).',
    '2. `result.features`: what the product does today, as users see it, each with an id in',
    '   kebab-case, a title, a one-sentence description, and claims that can be checked by running',
    '   the product or its tests. Prefer fewer, user-visible features over internal details.',
    '3. `result.knowledge`: notes for coding agents that will change this repository.',
    '   `architecture` is a few short paragraphs: how the code is organised, the main modules and',
    '   how they depend on each other, and what to know before changing them. `conventions` lists',
    '   up to ten one-line rules the code follows that its linters do not enforce. Use null when',
    '   there is too little code to say anything useful.',
    '',
    'Base everything on the code, the README, and the tests; do not invent features.',
    'Put a short note for the maintainer in `summary`. Use status "blocked" only when the repository',
    'cannot be read, and "declined" when there is nothing to draft from, such as an empty repository.',
  ].join('\n');
}
