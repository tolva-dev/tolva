import { fitted, type CommentLimit } from '../../../../runtime/report/limit.ts';
import { severityBadges } from '../../../../runtime/report/markdown.ts';
import { answer, type Placed } from './placed.ts';

/** A line comment: badge and title, reasoning, the fix as a suggestion, the reproduction collapsed. */
export function commentBody(placed: Placed, limit: CommentLimit): string {
  return fitted(findingLines(placed), [], [], limit);
}

export function findingLines(placed: Placed): string[] {
  const { finding } = placed;
  return [
    `**${severityBadges[finding.severity]} · ${finding.title}**`,
    '',
    finding.reasoning,
    '',
    ...(placed.inline && finding.suggestion ? suggestion(finding.suggestion) : []),
    ...(finding.reproduction ? reproduction(finding.reproduction) : []),
    `<sub>${answer(placed)}</sub>`,
  ];
}

function suggestion(text: string): string[] {
  const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return [`${fence}suggestion`, text.replace(/\n$/, ''), fence, ''];
}

function reproduction(text: string): string[] {
  return ['<details>', '<summary>Reproduction</summary>', '', text, '', '</details>', ''];
}
