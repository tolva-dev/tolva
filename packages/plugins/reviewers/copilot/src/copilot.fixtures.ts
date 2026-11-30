import type { ReviewThreadComment, SubmittedReview } from '@tolva/forge';

/*
 * Fabricated from the public shape of Copilot code review on GitHub, not recorded from a real pull
 * request: the review comes from `copilot-pull-request-reviewer[bot]` with the state COMMENTED, and
 * its inline comments are written as `Copilot`, in plain prose with optional suggestion blocks.
 */

export const head = 'b'.repeat(40);

export function copilotReviewOf(overrides: Partial<SubmittedReview> = {}): SubmittedReview {
  return {
    author: 'copilot-pull-request-reviewer[bot]',
    state: 'commented',
    commitId: head,
    body: [
      '## Pull Request Overview',
      '',
      'This PR adds a retry loop to the job worker and moves queue polling into its own module.',
      '',
      'Copilot reviewed 4 out of 4 changed files in this pull request and generated 2 comments.',
    ].join('\n'),
    ...overrides,
  };
}

export const unreviewedBody =
  "Copilot wasn't able to review any files in this pull request.\n\nFiles not reviewed (1)";

export function copilotComment(
  body: string,
  overrides: Partial<ReviewThreadComment> = {},
): ReviewThreadComment {
  return {
    author: 'Copilot',
    path: 'src/worker/retry.ts',
    line: 27,
    commitId: head,
    body,
    resolved: false,
    ...overrides,
  };
}

export const bodies = {
  bug: [
    'The retry condition is inverted: `shouldRetry` returns true once `attempts` exceeds `maxAttempts`, so failed jobs are retried forever.',
    '',
    '```suggestion',
    '    if (attempts < maxAttempts && shouldRetry(error)) {',
    '```',
  ].join('\n'),
  nitpick:
    '[nitpick] Consider extracting the backoff delay into a named constant. It is repeated in two places.',
  plain:
    'The polling interval is read from the environment on every tick. Reading it once at startup would avoid repeated parsing.',
  naming: 'The name `tmp` does not say what it holds; `pendingJobs` would improve readability.',
  suggestionOnly: '```suggestion\nconst delay = backoff(attempts);\n```',
};
