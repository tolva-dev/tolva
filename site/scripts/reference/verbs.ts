import { builtInTopics, type Topic } from '@tolva/core';
import { builtins } from '../../../packages/cli/src/runtime/builtins/index.ts';
import { code, orDash, sentence, table, type Page } from './markdown.ts';

const answeredBy = {
  writers: 'anyone with write access',
  owners: 'the repository owners',
} as const;

export function verbsPage(): Page {
  return {
    file: 'tolva-commands.md',
    title: '/tolva commands',
    description: 'The verbs a person writes as /tolva lines in issue and pull request comments.',
    order: 6,
    body: [
      'tolva asks for a decision in a comment; a person answers with a line `/tolva <verb> [argument]` in a reply. Each topic accepts its own verbs. A verb that *stops* wins over every other answer to the same question, since stopping is always safe.',
      '',
      ...[...builtInTopics, ...builtins.topics].flatMap(topicSection),
    ],
  };
}

function topicSection(topic: Topic): string[] {
  const rows = topic.options.map((option) => [
    code(`/tolva ${option.verb}${option.argument ? ' [argument]' : ''}`),
    option.stops ? 'yes' : 'no',
    orDash(option.summary && sentence(capitalized(option.summary))),
  ]);
  return [
    `## ${topic.id}`,
    '',
    `Answered by ${answeredBy[topic.answeredBy]}. ${defaultText(topic)}`,
    '',
    table(['Command', 'Stops', 'Summary'], rows),
    '',
  ];
}

function defaultText({ default: fallback }: Topic): string {
  if (fallback.verb === 'wait') return 'Without an answer the decision stays open.';
  const after = fallback.afterDays === undefined ? '' : ` after ${fallback.afterDays} days`;
  return `Without an answer ${code(fallback.verb)} applies${after}.`;
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
