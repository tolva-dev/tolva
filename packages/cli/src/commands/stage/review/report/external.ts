import type { CheckedFinding, ModelFinding, ReviewOutcome } from '@tolva/core';
import type { Links } from '../../../../runtime/report/links.ts';
import {
  capped,
  plural,
  severityBadges,
  type Section,
} from '../../../../runtime/report/markdown.ts';
import type { ReviewReportInput } from './input.ts';
import { reviewerName, where } from './placed.ts';

const maxFindings = 30;
const verdictIcons = {
  confirmed: '✅ confirmed',
  refuted: '❌ refuted',
  unverified: '❔ unverified',
};

/** Each external reviewer's findings, with what tolva's refuter said about them and why. */
export function externalSections({ external, ...links }: ReviewReportInput): Section[] {
  return external.map((outcome) => section(links, outcome));
}

function section(links: Links, outcome: ReviewOutcome): Section {
  const title = reviewerName(outcome.reviewer);
  if (outcome.status !== 'ran')
    return { status: 'fail', title, result: 'did not review', body: [outcome.error ?? ''] };
  const checked = outcome.checked;
  const body = checked
    ? capped(checked, maxFindings, (each) => checkedLine(links, each), 'findings')
    : capped(outcome.findings, maxFindings, (each) => findingLine(links, each), 'findings');
  return { status: 'info', title, result: resultOf(outcome), body };
}

function resultOf(outcome: ReviewOutcome): string {
  if (!outcome.checked) return plural(outcome.findings.length, 'finding');
  const kept = outcome.findings.length;
  return `${kept} kept, ${outcome.refuted} refuted by ${outcome.refuter}`;
}

function checkedLine(links: Links, { finding, verdict, reason }: CheckedFinding): string {
  return `${findingLine(links, finding)} · ${verdictIcons[verdict]}${reason ? `: ${reason}` : ''}`;
}

function findingLine(links: Links, finding: ModelFinding): string {
  const place = where(links, finding.path, finding.line);
  return `- ${severityBadges[finding.severity]} · **${finding.title}** · ${place}`;
}
