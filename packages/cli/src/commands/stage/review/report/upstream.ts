import { outboundText, type ReviewOutcome, type UpstreamSummary } from '@tolva/core';
import { plural, table, type Section } from '../../../../runtime/report/markdown.ts';
import type { ReviewReportInput } from './input.ts';

const changesLimit = 1200;
const header = ['Package', 'Ecosystem', 'Version', 'Referenced here', 'Upstream diff', 'Notes'];

/** What the dependency review read upstream for each update. */
export function upstreamSection({ outcome }: ReviewReportInput): Section | undefined {
  const upstream = outcome.upstream ?? [];
  if (upstream.length === 0) return undefined;
  return {
    status: 'info',
    title: 'Dependency updates',
    result: plural(upstream.length, 'update'),
    body: [...table(header, upstream.map(row)), ...reading(outcome.upstreamReview)],
  };
}

/** The reviewer's own reading of the upstream changes, under the table. */
function reading(review: ReviewOutcome['upstreamReview']): string[] {
  if (!review) return [];
  const usage = review.touchesUsage ? 'touches' : 'does not touch';
  return [
    '',
    `**Upstream** (${usage} this repository's usage): ${outboundText(review.changes, changesLimit)}`,
  ];
}

function row(update: UpstreamSummary): string[] {
  return [
    `\`${update.name}\``,
    update.ecosystem,
    `${update.from} → ${update.to}`,
    plural(update.references, 'place'),
    plural(update.diffLines, 'line'),
    update.notes.join('; ') || '—',
  ];
}
