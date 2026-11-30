import type { Agent } from '@tolva/agents';
import { judge, reviewOutcomeFindings } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import {
  expectRendered,
  hostile,
  hostileShort,
  postedTexts,
} from '../../../runtime/edits/edits.fixtures.ts';
import { fakeSite } from '../../../runtime/forge/forge.fixtures.ts';
import { pullWrite } from '../../../runtime/writer/build.ts';
import { refuteReply } from './refute.fixtures.ts';
import { reviewReport } from './report/index.ts';
import { runReview } from './review.ts';
import { reviewReply } from './review.fixtures.ts';

const head = 'c3f8bb0a1d2e3f405162738495a6b7c8d9e0f1a2';

const finding = (line: number) => ({
  path: 'src/mul.ts',
  line,
  severity: 'high',
  title: hostile,
  reasoning: hostile,
  reproduction: hostile,
  suggestion: `a * b; // ${hostileShort}`,
});

function agent(reply: (prompt: string) => string): Agent {
  return {
    name: 'claude',
    run: async ({ prompt }) => ({ agent: 'claude', ok: true, message: reply(prompt) }),
  };
}

const reviewer = agent((prompt) =>
  prompt.includes('Another reviewer')
    ? refuteReply('confirmed', hostileShort)
    : reviewReply([finding(1), finding(9)], {
        summary: hostileShort,
        risk: { level: 'high', riskiest: [{ path: 'src/mul.ts', why: hostile }] },
      }),
);

async function postedReview(reviewing = reviewer) {
  const pull = { title: 't', body: 'b', diff: '' };
  const outcome = await runReview({ reviewer: reviewing, refuter: reviewing, cwd: '/w', pull });
  const context = { origin: 'human', areas: [] };
  const judged = judge(reviewOutcomeFindings(outcome), { context, head }).findings;
  const files = [{ path: 'src/mul.ts', added: [], removed: [], addedLines: [1] }];
  const input = { forge: fakeSite, head, number: 5, verdict: 'fail' as const, outcome, judged };
  const post = reviewReport({ ...input, external: [], files });
  const review = { commit: head, ...post };
  return postedTexts(pullWrite('review', { number: 5, head }, review, { command: 'stage:review' }));
}

describe('model text in the review', () => {
  it('renders the summary, risk, and every finding field in the body and the line comments', async () => {
    const [body = '', ...comments] = await postedReview();
    expect(comments).toHaveLength(1);
    [body, ...comments].forEach(expectRendered);
    expect(body).toContain('`@octocat`');
    expect(comments[0]).toContain('```suggestion\na * b; // Look  at @octocat \n```');
    expect(body.match(/<!-- tolva:own -->/g)).toHaveLength(1);
  });

  it('keeps decorators in a suggestion and in inline code as written', async () => {
    const decorated = {
      ...finding(1),
      title: 'Missing `@Override`',
      reasoning: 'Add `@Override` so @octocat sees the compiler check it.',
      reproduction: null,
      suggestion: '@Override\npublic String toString() {',
    };
    const replying = agent((prompt) =>
      prompt.includes('Another reviewer')
        ? refuteReply('confirmed', 'right')
        : reviewReply([decorated], { summary: 'ok' }),
    );
    const [, comment = ''] = await postedReview(replying);
    expect(comment).toContain('```suggestion\n@Override\npublic String toString() {\n```');
    expect(comment).toContain('Missing `@Override`');
    expect(comment).toContain('Add `@Override` so `@octocat` sees');
  });
});
