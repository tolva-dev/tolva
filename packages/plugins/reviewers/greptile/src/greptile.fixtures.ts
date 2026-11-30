import type { IssueComment, ReviewThreadComment, SubmittedReview } from '@tolva/forge';

/*
 * Fabricated from Greptile's public output format, not recorded from a real pull request: the
 * `greptile-apps[bot]` summary starts with `<!-- greptile_comment -->` and names the last reviewed
 * commit, and inline comments carry a P0-P3 badge and a bold title (older ones a bold `logic:`,
 * `syntax:`, or `style:` prefix).
 */

export const head = 'c0ffee1'.padEnd(40, 'd');
export const author = 'greptile-apps[bot]';

const summaryBody = (sha: string) =>
  [
    '<!-- greptile_comment -->',
    '',
    '<h3>Greptile Summary</h3>',
    '',
    'Adds a user lookup endpoint and caches results in memory.',
    '',
    '<h3>Confidence Score: 3/5</h3>',
    '',
    `<sub>Last reviewed commit: [${sha.slice(0, 7)}](https://github.com/o/r/commit/${sha})</sub>`,
  ].join('\n');

export function summaryComment(sha = head, overrides: Partial<IssueComment> = {}): IssueComment {
  return { author, body: summaryBody(sha), createdAt: '2026-11-20T10:00:00Z', ...overrides };
}

export function summaryReview(overrides: Partial<SubmittedReview> = {}): SubmittedReview {
  return { author, state: 'commented', commitId: head, body: summaryBody(head), ...overrides };
}

const badgeOf = (priority: string) =>
  `<a href="https://app.greptile.com/review"><img alt="${priority}" src="https://greptile-static-assets.s3.amazonaws.com/badges/${priority.toLowerCase()}.svg" align="top"></a>`;

export const bodies = {
  p1: [
    `${badgeOf('P1')} **Unchecked \`null\` from \`findUser\`**`,
    '',
    '`findUser` returns `null` for an unknown id, but `user.email` is read unconditionally, so the handler throws for unknown ids.',
    '',
    '```suggestion',
    '  if (!user) return res.status(404).end();',
    '```',
  ].join('\n'),
  p2: `${badgeOf('P2')} **Cache never evicts entries**\n\nThe map grows with every distinct id.`,
  p3: `${badgeOf('P3')} **Prefer \`const\`**\n\n\`result\` is never reassigned.`,
  logic: '**logic:** The comparison uses `<=`, so the last page is fetched twice. Use `<` instead.',
  style: '**style:** Inconsistent quote style in this file.',
  syntax: '**syntax:** Missing closing parenthesis.',
  plain: 'Consider logging the error before rethrowing it.',
};

export function greptileComment(
  body: string,
  overrides: Partial<ReviewThreadComment> = {},
): ReviewThreadComment {
  return {
    author,
    path: 'src/users/handler.ts',
    line: 14,
    commitId: head,
    body,
    resolved: false,
    ...overrides,
  };
}
