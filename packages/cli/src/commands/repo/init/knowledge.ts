import { knowledgePath, maxGuidanceFile } from '../../../runtime/config/guidance.ts';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import { factsLines, type KnowledgeFacts } from './knowledge-facts.ts';

export type { KnowledgeFacts } from './knowledge-facts.ts';

export { knowledgePath } from '../../../runtime/config/guidance.ts';

/** What agents read of the file; the template stays well under it to leave room for the owner. */
export const knowledgeLimit = maxGuidanceFile;

/** The architecture notes and conventions an agent drafted, already shaped as agent text. */
export interface KnowledgeDraft {
  architecture: string;
  conventions: string[];
}

/** A part of the file tolva writes between its markers and refreshes on `repo:init --update`. */
export interface KnowledgeSection {
  name: 'facts' | 'draft';
  lines: string[];
}

/** The sections tolva owns: the detected facts and, when an agent drafted it, the draft. */
export function knowledgeSections(facts: KnowledgeFacts, draft?: KnowledgeDraft) {
  const sections: KnowledgeSection[] = [{ name: 'facts', lines: factsLines(facts) }];
  return draft ? [...sections, { name: 'draft' as const, lines: draftLines(draft) }] : sections;
}

/** `.tolva/knowledge.md` as `repo:init` proposes it; without a draft the owner fills the notes. */
export function knowledgeFile(facts: KnowledgeFacts, draft?: KnowledgeDraft): FileChange {
  const sections = knowledgeSections(facts, draft).flatMap((section) => [
    ...markedLines(section),
    '',
  ]);
  const content = [...preamble, ...sections, ...(draft ? [] : placeholders), ...ownerNotes];
  return { path: knowledgePath, content: content.join('\n') };
}

/** The section between its markers, the form `repo:init --update` finds it by. */
export function markedLines({ name, lines }: KnowledgeSection): string[] {
  return [
    `<!-- tolva:knowledge:begin ${name} -->`,
    ...lines,
    `<!-- tolva:knowledge:end ${name} -->`,
  ];
}

/** A marker line: `begin` or `end`, and the section name. */
export const markerPattern = /^<!-- tolva:knowledge:(begin|end) ([a-z]+) -->$/;

function draftLines({ architecture, conventions }: KnowledgeDraft): string[] {
  const rules = conventions.map((rule) => `- ${rule}`);
  return [
    '## Architecture',
    '',
    architecture || 'Not drafted.',
    '',
    '## Conventions',
    '',
    ...(rules.length > 0 ? rules : ['Not drafted.']),
  ];
}

const preamble = [
  '# Knowledge',
  '',
  'Notes for the agents tolva runs on this repository: how it is built and laid out, and the',
  'conventions to follow. Agents read this file from the default branch with every task, up to',
  `${knowledgeLimit.toLocaleString('en-US')} characters. tolva writes only between its`,
  '`tolva:knowledge` markers, and `repo:init --update` refreshes only those parts; delete a',
  'marked part to keep tolva out of it. Everything else is yours.',
  '',
];

const placeholders = [
  '## Architecture',
  '',
  'How the code is organised and why; what an agent must know before changing it.',
  '',
  '## Conventions',
  '',
  '- Rules the code follows that no linter checks.',
  '',
];

const ownerNotes = [
  '## Notes',
  '',
  'Decisions, pitfalls, and anything else agents should know.',
  '',
];
