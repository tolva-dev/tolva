// An external reviewer: a review service whose comments on a head tolva reads as findings. `Forge`
// and `ReviewOutcome` are the host's types (`@tolva/forge` and `@tolva/core`, not published yet);
// the shapes below mirror the parts this example uses, and tolva checks them structurally.
import { definePlugin, type ExternalReviewer, type Severity } from '@tolva/plugin';

interface Gate {
  name: string;
  conclusion: 'pending' | 'success' | 'failure' | 'neutral' | 'skipped';
}

interface ReviewComment {
  author: string;
  path: string;
  line: number | null;
  body: string;
  resolved: boolean;
}

/** The read-only forge reviewers receive; only the reads this example makes. */
interface ForgeView {
  checks(sha: string): Promise<Gate[]>;
  reviewComments(pull: number): Promise<ReviewComment[]>;
}

interface Finding {
  path: string;
  line?: number;
  severity: Severity;
  title: string;
  reasoning: string;
}

interface ReviewOutcome {
  status: 'ran' | 'error' | 'skipped';
  reviewer: string;
  refuter: string;
  findings: Finding[];
  refuted: number;
  error?: string;
}

const bot = 'acme-review[bot]';
const names = { reviewer: 'acme-review', refuter: 'none', refuted: 0 };

function findingOf(comment: ReviewComment): Finding {
  const [title = 'Acme Review comment', ...rest] = comment.body.split('\n');
  const severity: Severity = title.startsWith('[high]') ? 'high' : 'medium';
  return {
    path: comment.path,
    line: comment.line ?? 1,
    severity,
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

export const acmeReview: ExternalReviewer<ForgeView, ReviewOutcome> = { id: 'acme-review', read };

export default definePlugin({ name: 'tolva-plugin-acme-review', reviewers: [acmeReview] });
