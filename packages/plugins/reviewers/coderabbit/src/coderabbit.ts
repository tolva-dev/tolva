import type { ModelFinding, ReviewOutcome } from '@tolva/core';
import type { Forge, ReviewThreadComment } from '@tolva/forge';

const checkName = 'CodeRabbit';
const author = 'coderabbitai[bot]';
const severities: [string, ModelFinding['severity']][] = [
  ['Critical', 'high'],
  ['Major', 'high'],
  ['Minor', 'medium'],
  ['Trivial', 'low'],
  ['Nitpick', 'low'],
];

/** Reads CodeRabbit's review of the head: its check run says whether it finished, its comments are the findings. */
export async function coderabbitReview(
  forge: Forge,
  number: number,
  head: string,
): Promise<ReviewOutcome | 'waiting'> {
  const run = (await forge.checks(head)).find((check) => check.name === checkName);
  if (!run || run.conclusion === 'pending') return 'waiting';
  const names = { reviewer: 'coderabbit', reviewerName: 'CodeRabbit', refuter: 'none', refuted: 0 };
  if (run.conclusion !== 'success') {
    const error = `CodeRabbit did not review this head (${run.title ?? run.conclusion})`;
    return { status: 'error', ...names, findings: [], error };
  }
  const current = (await forge.reviewComments(number)).filter(
    (c) => c.author === author && c.line !== null && !c.resolved,
  );
  const findings = current.flatMap(findingOf);
  return {
    status: 'ran',
    ...names,
    findings,
    summary: `CodeRabbit left ${findings.length} open comment(s).`,
  };
}

export function findingOf(comment: ReviewThreadComment): ModelFinding[] {
  const lines = comment.body.split('\n').map((line) => line.trim());
  const header = lines.findIndex((line) => line.includes('** · **'));
  if (header === -1) return [];
  const severity =
    severities.find(([label]) => lines[header]?.includes(`${label}**`))?.[1] ?? 'medium';
  const rest = lines.slice(header + 1).filter(Boolean);
  const title =
    rest.find((line) => line.startsWith('**') && line.endsWith('**'))?.slice(2, -2) ??
    'CodeRabbit comment';
  const reasoning = rest.find((line) => !line.startsWith('**') && !line.startsWith('<')) ?? '';
  return [
    {
      path: comment.path,
      line: comment.line ?? 1,
      severity,
      title,
      reasoning: reasoning.slice(0, 600),
    },
  ];
}
