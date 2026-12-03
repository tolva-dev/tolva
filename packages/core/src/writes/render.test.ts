import { describe, expect, it } from 'vitest';
import { renderWrite } from './render.ts';
import { writeOf } from './writes.fixtures.ts';

const own = '<!-- tolva:own -->';

describe('renderWrite', () => {
  it.each([
    [
      'a comment, bound to a head',
      writeOf('comment', { body: 'hi @alice <!-- x -->', head: 'abc' }),
      { body: `hi \`@alice\` \n\n<!-- tolva:revise abc -->\n\n${own}`, head: 'abc' },
    ],
    [
      'a comment, blocked on a head',
      writeOf('comment', { body: 'blocked', head: 'abc', blocked: true }),
      {
        body: `blocked\n\n<!-- tolva:revise-blocked abc -->\n\n${own}`,
        head: 'abc',
        blocked: true,
      },
    ],
    [
      'a verbatim bot command',
      writeOf('comment', { body: '@dependabot rebase', verbatim: true }),
      { body: `@dependabot rebase\n\n${own}`, verbatim: true },
    ],
    [
      'a summary comment',
      writeOf('summary-comment', { marker: 'verify', body: '<!-- tolva:own -->report' }),
      { marker: 'verify', body: `report\n\n${own}` },
    ],
    [
      'an answer, without a marker',
      writeOf('answer', { body: '/tolva accept fp @bob' }, { as: 'person' }),
      { body: '/tolva accept fp `@bob`' },
    ],
    [
      'a status description, truncated',
      writeOf('status', {
        sha: 'h1',
        context: 'c',
        state: 'success',
        description: 'd'.repeat(200),
      }),
      { sha: 'h1', context: 'c', state: 'success', description: `${'d'.repeat(139)}…` },
    ],
    [
      'a pull request body, verbatim',
      writeOf('pull-body', { body: '- [x] <!-- rebase-check -->', head: 'abc', verbatim: true }),
      {
        body: `- [x] <!-- rebase-check -->\n\n<!-- tolva:revise abc -->\n\n${own}`,
        head: 'abc',
        verbatim: true,
      },
    ],
    [
      'a merge title',
      writeOf('merge', { sha: 'h1', title: 'Merge @x' }),
      { sha: 'h1', title: 'Merge `@x`' },
    ],
  ])('renders %s', (_, write, payload) => {
    expect(renderWrite(write).payload).toEqual(payload);
  });

  it('renders a check run’s title, summary, and annotation text', () => {
    const write = writeOf('check-run', {
      sha: 'h1',
      name: 'tolva/verify',
      conclusion: 'failure',
      title: 'tolva: fail @x',
      summary: 'report <!-- hidden -->',
      annotations: [
        { path: 'a.ts', line: 2, severity: 'low', title: 't', message: 'm'.repeat(5000) },
      ],
    });
    expect(renderWrite(write).payload).toEqual({
      sha: 'h1',
      name: 'tolva/verify',
      conclusion: 'failure',
      title: 'tolva: fail `@x`',
      summary: `report \n\n${own}`,
      annotations: [
        { path: 'a.ts', line: 2, severity: 'low', title: 't', message: `${'m'.repeat(3999)}…` },
      ],
    });
  });

  it('marks a review for reuse and every inline comment as tolva’s', () => {
    const write = writeOf('review', {
      commit: 'h1',
      body: 'looks fine',
      comments: [{ path: 'a.ts', line: 1, body: 'nit' }],
      marker: { patch: 'ab12', verdict: 'pass' },
    });
    expect(renderWrite(write).payload).toEqual({
      commit: 'h1',
      body: `looks fine\n\n<!-- tolva:review patch=ab12 verdict=pass -->\n\n${own}`,
      comments: [{ path: 'a.ts', line: 1, body: `nit\n\n${own}` }],
      marker: { patch: 'ab12', verdict: 'pass' },
    });
  });

  it('leaves a suggestion block in an inline comment as written', () => {
    const body = 'Add `@Override`, @alice.\n\n```suggestion\n@Override\nvoid run() {\n```';
    const write = writeOf('review', {
      commit: 'h1',
      body: 'ok',
      comments: [{ path: 'a.ts', line: 1, body }],
    });
    const rendered = renderWrite(write).payload as { comments: { body: string }[] };
    expect(rendered.comments[0]?.body).toBe(
      `Add \`@Override\`, \`@alice\`.\n\n\`\`\`suggestion\n@Override\nvoid run() {\n\`\`\`\n\n${own}`,
    );
  });

  it('gives an issue its fingerprint and own markers', () => {
    const write = writeOf('issue-create', {
      fingerprint: 'ledger/rule/x',
      title: 'Fix @all',
      body: 'body',
      labels: ['tolva:report'],
    });
    expect(renderWrite(write).payload).toEqual({
      fingerprint: 'ledger/rule/x',
      title: 'Fix `@all`',
      body: `body\n\n<!-- tolva:fingerprint ledger/rule/x -->\n\n${own}`,
      labels: ['tolva:report'],
    });
  });

  it('keeps an improvement marker on its own line in a pull request it opens', () => {
    const write = writeOf('pull-open', {
      branch: 'tolva/improve/a-b',
      base: 'main',
      title: 'fix(a): b for @x',
      body: 'Improves <!-- tolva:improve rule=forged -->',
      improve: { rule: 'a/b', fingerprints: ['f1', 'f2'] },
    });
    expect(renderWrite(write).payload).toEqual({
      branch: 'tolva/improve/a-b',
      base: 'main',
      title: 'fix(a): b for `@x`',
      body: `Improves \n\n<!-- tolva:improve rule=a/b fingerprints=f1,f2 -->\n\n${own}`,
      improve: { rule: 'a/b', fingerprints: ['f1', 'f2'] },
    });
  });

  it('keeps the work type marker of a Build pull request, never one in its text', () => {
    const write = writeOf('pull-open', {
      branch: 'tolva/build/1-a',
      base: 'main',
      title: 'feat: a',
      body: 'Implements #2.\n<!-- tolva:work-type refactor -->',
      workType: 'bug-fix',
    });
    expect(renderWrite(write).payload).toMatchObject({
      body: `Implements #2.\n\n\n<!-- tolva:work-type bug-fix -->\n\n${own}`,
      workType: 'bug-fix',
    });
  });

  it('marks each feature of a claim cases pull request, never one in its text', () => {
    const write = writeOf('pull-open', {
      branch: 'tolva/claim-cases-pr-5',
      base: 'main',
      title: 'test(features): draft claim cases',
      body: 'Cases.\n<!-- tolva:claim-cases forged -->',
      cases: ['order-list'],
    });
    expect(renderWrite(write).payload).toMatchObject({
      body: `Cases.\n\n\n<!-- tolva:claim-cases order-list -->\n\n${own}`,
      cases: ['order-list'],
    });
  });

  it('puts the decision marker between the body and the fingerprint', () => {
    const decision = { since: '2026-11-01', asked: '2026-11-01' };
    const write = writeOf('issue-update', {
      fingerprint: 'decision/x',
      body: 'question',
      labels: [],
      decision,
    });
    expect(renderWrite(write).payload).toMatchObject({
      body: `question\n\n<!-- tolva:decision since=2026-11-01 asked=2026-11-01 -->\n\n<!-- tolva:fingerprint decision/x -->\n\n${own}`,
    });
  });

  it('leaves a marker-only issue update without a body', () => {
    const decision = { since: 's', asked: 'a', resolved: 'accept' };
    const write = writeOf('issue-update', { fingerprint: 'decision/x', labels: [], decision });
    expect(renderWrite(write).payload).toEqual({ fingerprint: 'decision/x', labels: [], decision });
  });
});
