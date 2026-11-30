import type { ReviewComment } from '@tolva/forge';
import { fitted } from '../../../../runtime/report/limit.ts';
import { details, type Section } from '../../../../runtime/report/markdown.ts';
import { commentBody } from './comment.ts';
import { externalSections } from './external.ts';
import { elsewhere, findingTable, risk } from './findings.ts';
import { footer } from './footer.ts';
import { headline } from './headline.ts';
import type { ReviewReportInput } from './input.ts';
import { placed } from './placed.ts';
import { upstreamSection } from './upstream.ts';

export type { ReviewReportInput, ReviewVerdict } from './input.ts';

export interface ReviewPost {
  body: string;
  comments: ReviewComment[];
}

/**
 * The `tolva/review` review: what needs a person, the risk and every finding first, then the other
 * reviewers and the dependency facts collapsed; findings on added lines also as line comments.
 */
export function reviewReport(input: ReviewReportInput): ReviewPost {
  const required = [...headline(input), ...risk(input), ...findingTable(input)];
  const sections = [elsewhere(input), ...externalSections(input), upstreamSection(input)].filter(
    (section): section is Section => section !== undefined,
  );
  return {
    body: fitted(required, sections.map(details), footer(input), input.forge),
    comments: comments(input),
  };
}

function comments(input: ReviewReportInput): ReviewComment[] {
  return placed(input)
    .filter((each) => each.inline)
    .map((each) => ({
      path: each.finding.path,
      line: each.finding.line ?? 1,
      body: commentBody(each, input.forge),
    }));
}
