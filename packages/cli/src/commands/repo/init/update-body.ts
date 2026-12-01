import { investigationSection } from './body.ts';
import type { InitInvestigation } from './render.ts';

/** The pull request body of `repo:init --update`: what joined the suggestion and why it is off. */
export function updateBody(added: readonly string[], investigation?: InitInvestigation): string {
  return [
    'Refreshes the runtime setup tolva suggests in `.tolva/config.yml` for this repository.',
    '',
    '## Added to the suggestion',
    '',
    ...added.map((name) => `- \`${name}\``),
    '',
    ...investigationSection(investigation),
    '## Before merging',
    '',
    'Only the commented-out `verify.runtime` block changed: every line you uncommented is kept as',
    'it was, and what it enables is not suggested again. The new entries stay commented out because',
    "enabling them runs the repository's own code on the machine or CI that verifies; read them",
    'before uncommenting any.',
  ].join('\n');
}
