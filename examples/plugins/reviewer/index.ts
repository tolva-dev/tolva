// An external reviewer: a review service whose comments on a head tolva reads as findings. The
// read-only `ForgeView` it gets and the `ReviewOutcome` it returns are host types published in
// `@tolva/plugin`.
import {
  definePlugin,
  type ExternalReviewer,
  type ForgeView,
  type ModelFinding,
  type ReviewOutcome,
  type ReviewThreadComment,
} from '@tolva/plugin';

const bot = 'acme-review[bot]';
const names = { reviewer: 'acme-review', refuter: 'none', refuted: 0 };

function findingOf(comment: ReviewThreadComment): ModelFinding {
  const [title = 'Acme Review comment', ...rest] = comment.body.split('\n');
  return {
    path: comment.path,
    line: comment.line ?? 1,
    severity: title.startsWith('[high]') ? 'high' : 'medium',
    title,
    reasoning: rest.join(' '),
  };
}

async function read(
  forge: ForgeView,
  pull: number,
  head: string,
): Promise<ReviewOutcome | 'waiting'> {
  const gate = (await forge.checks(head)).find((check) => check.name === 'Acme Review');
  if (!gate || gate.conclusion === 'pending') return 'waiting';
  if (gate.conclusion !== 'success')
    return { status: 'error', ...names, findings: [], error: 'Acme Review failed' };
  const open = (await forge.reviewComments(pull)).filter((c) => c.author === bot && !c.resolved);
  return { status: 'ran', ...names, findings: open.map(findingOf) };
}

export const acmeReview: ExternalReviewer = { id: 'acme-review', read };

export default definePlugin({ name: 'tolva-plugin-acme-review', reviewers: [acmeReview] });
