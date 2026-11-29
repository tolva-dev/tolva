import type { Links } from '../../../../runtime/report/links.ts';
import {
  more,
  plural,
  severityBadges,
  table,
  type Section,
} from '../../../../runtime/report/markdown.ts';
import { findingLines } from './comment.ts';
import type { ReviewReportInput } from './input.ts';
import { answer, externalPlaced, placed, where, type Placed } from './placed.ts';

const maxFindings = 25;
const maxRisky = 10;
const riskBadges = { high: '🔴 high', medium: '🟠 medium', low: '🟢 low' } as const;

/** The risk level and the places to look at first, each linked into the head. */
export function risk({ outcome, ...links }: ReviewReportInput): string[] {
  if (!outcome.risk) return [];
  const { level, riskiest } = outcome.risk;
  const places = riskiest.slice(0, maxRisky).map((r) => `- ${where(links, r.path)}: ${r.why}`);
  return [
    `### Risk: ${riskBadges[level]}`,
    '',
    ...places,
    ...more(riskiest.length - maxRisky, 'places'),
    '',
  ];
}

/** One row per confirmed finding of any reviewer, with where it is and what to copy. */
export function findingTable(input: ReviewReportInput): string[] {
  const all = [...placed(input), ...externalPlaced(input)];
  if (all.length === 0) return [];
  const rows = all.slice(0, maxFindings).map((each) => row(input, each));
  const header = ['Severity', 'Finding', 'Where', 'Answer'];
  return [
    '### Findings',
    '',
    ...table(header, rows),
    ...more(all.length - maxFindings, 'findings'),
    '',
  ];
}

/** Findings not on an added line get no line comment, so their reasoning goes here. */
export function elsewhere(input: ReviewReportInput): Section | undefined {
  const outside = placed(input).filter((each) => !each.inline);
  if (outside.length === 0) return undefined;
  const body = outside
    .slice(0, maxFindings)
    .flatMap((each) => [
      `#### ${where(input, each.finding.path, each.finding.line)}`,
      '',
      ...findingLines(each),
      '',
    ]);
  const result = plural(outside.length, 'finding');
  return { status: 'info', title: 'Outside the changed lines', result, body };
}

function row(links: Links, each: Placed): string[] {
  const { finding } = each;
  const place = `${where(links, finding.path, finding.line)}${note(each)}`;
  return [severityBadges[finding.severity], finding.title, place, answer(each)];
}

function note({ inline, reviewer }: Placed): string {
  if (reviewer) return ` (${reviewer})`;
  return inline ? '' : ' (below)';
}
