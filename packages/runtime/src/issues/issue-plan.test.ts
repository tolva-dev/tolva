import type { Issue } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { revisionOf } from '@tolva/core';
import { issueBody, planIssues, type IssueDraft, type IssueGuard } from './issue-plan.ts';

describe('planIssues', () => {
  it.each<{
    name: string;
    open: Issue[];
    drafts: IssueDraft[];
    guard?: IssueGuard;
    plan: string[];
  }>([
    { name: 'nothing to do', open: [], drafts: [], plan: [] },
    { name: 'a new fingerprint', open: [], drafts: [draft('a')], plan: ['a created'] },
    {
      name: 'more new fingerprints than the guard allows',
      open: [],
      drafts: [draft('a'), draft('b')],
      plan: ['a created', 'b deferred'],
    },
    {
      name: 'a closed guard',
      open: [],
      drafts: [draft('a')],
      guard: { maxNew: 0 },
      plan: ['a deferred'],
    },
    {
      name: 'an existing issue that says the same',
      open: [issue('a', 4)],
      drafts: [draft('a'), draft('b')],
      plan: ['a unchanged #4', 'b created'],
    },
    {
      name: 'an existing issue with an old body',
      open: [issue('a', 4, { body: 'old <!-- tolva:fingerprint a -->' })],
      drafts: [draft('a')],
      plan: ['a updated #4'],
    },
    {
      name: 'a vanished fingerprint without closing',
      open: [issue('a', 4)],
      drafts: [],
      plan: [],
    },
    {
      name: 'a vanished fingerprint with closing',
      open: [issue('a', 4), issue('b', 5)],
      drafts: [draft('b')],
      guard: { maxNew: 1, closeMissing: true },
      plan: ['b unchanged #5', 'a closed #4'],
    },
    {
      name: 'an issue people opened under the label',
      open: [issue('a', 4, { body: 'no marker here' })],
      drafts: [],
      guard: { maxNew: 1, closeMissing: true },
      plan: [],
    },
  ])('plans $name', ({ open, drafts, guard, plan }) => {
    const steps = planIssues(open, drafts, guard);
    expect(
      steps.map((s) =>
        [s.fingerprint, s.outcome, s.number && `#${s.number}`].filter(Boolean).join(' '),
      ),
    ).toEqual(plan);
  });

  it('carries the writes each step needs, as raw text for the writer to render', () => {
    const open = [issue('a', 4, { title: 'old', labels: ['other'] }), issue('c', 6)];
    const steps = planIssues(open, [draft('a'), draft('b')], { maxNew: 1, closeMissing: true });
    const expected = (number: number) => ({
      revision: revisionOf(open.find((o) => o.number === number)?.body ?? ''),
    });
    expect(steps.map((step) => step.write)).toMatchObject([
      {
        kind: 'issue-update',
        subject: { kind: 'issue', number: 4 },
        payload: { fingerprint: 'a', title: 'Title a', body: 'Body a', labels: [label] },
        expected: expected(4),
      },
      {
        kind: 'issue-create',
        subject: { kind: 'repository' },
        payload: { fingerprint: 'b', title: 'Title b', body: 'Body b', labels: [label] },
        expected: {},
      },
      { kind: 'issue-close', payload: { fingerprint: 'c' }, expected: expected(6) },
    ]);
  });

  it('only adds labels when the text is the same', () => {
    const [step] = planIssues([issue('a', 4, { labels: [] })], [draft('a')]);
    expect(step?.write?.payload).toEqual({ fingerprint: 'a', labels: [label] });
  });
});

describe('issueBody', () => {
  it('writes the markers after the sanitized body, before the fingerprint', () => {
    const body = issueBody({ ...draft('a'), body: 'Hi <!-- tolva:x -->', markers: ['<!-- m -->'] });
    expect(body).toBe('Hi \n\n<!-- m -->\n\n<!-- tolva:fingerprint a -->\n\n<!-- tolva:own -->');
  });
});

const label = 'tolva:report';

function draft(fingerprint: string): IssueDraft {
  return {
    fingerprint,
    title: `Title ${fingerprint}`,
    body: `Body ${fingerprint}`,
    labels: [label],
  };
}

function issue(fingerprint: string, number: number, overrides: Partial<Issue> = {}): Issue {
  return {
    number,
    url: `https://github.com/o/r/issues/${number}`,
    title: `Title ${fingerprint}`,
    body: issueBody(draft(fingerprint)),
    labels: [label],
    state: 'open',
    ...overrides,
  };
}
