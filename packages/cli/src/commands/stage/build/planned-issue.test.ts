import type { RunEvent } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { items, untyped } from './build.fixtures.ts';
import { attemptedBefore, attemptVersion } from './implement-attempts.ts';
import { openImplementations, readyIssues } from './implement-due.ts';
import { planDraft } from './plan-issues.ts';
import { implementBranch, isImplementBranch, readPlanned } from './planned-issue.ts';

const [csv, cancel] = items as [(typeof items)[0], (typeof items)[0]];

function planned(number: number, item = csv, state: Issue['state'] = 'open', known = {}): Issue {
  const draft = planDraft(5, { revision: 'r1', item }, new Map(Object.entries(known)));
  const body = `${draft.body}\n\n<!-- tolva:fingerprint ${draft.fingerprint} -->\n<!-- tolva:own -->`;
  return { number, url: `u/${number}`, title: item.title, body, labels: draft.labels, state };
}

const pull = (headRef: string) => ({ number: 40, headRef, headSha: 'h', draft: false });

describe('readPlanned', () => {
  it('reads the idea, key, claims, and dependencies planDraft wrote', () => {
    expect(readPlanned(planned(22, cancel, 'open', { 'csv-writer': 21 }))).toMatchObject({
      idea: 5,
      key: 'cancel-mail',
      claims: [
        { feature: 'order-cancel', claim: 'cancels' },
        { feature: 'order-cancel', claim: 'emails the owner' },
      ],
      dependsOn: [21],
      workType: 'feature-slice',
      diffBudget: 300,
    });
    expect(readPlanned(planned(22, cancel))?.dependsOn).toEqual([undefined]);
    expect(readPlanned(planned(21))?.dependsOn).toEqual([]);
  });

  it('reads no work type from an issue planned before plans typed items', () => {
    expect(readPlanned(planned(21, untyped(csv)))).not.toHaveProperty('workType');
  });

  it('reads nothing from an issue that is not a plan item', () => {
    const issue = { ...planned(21), body: 'x\n<!-- tolva:fingerprint decision/a/b -->' };
    expect(readPlanned(issue)).toBeUndefined();
  });
});

describe('implementation branches', () => {
  it.each([
    ['tolva/build/5-csv-writer', true],
    ['tolva/build/features-5', false],
    ['tolva/improve/x', false],
  ])('%s is an implementation branch: %s', (ref, expected) => {
    expect(isImplementBranch(ref)).toBe(expected);
  });

  it('names one branch per item', () => {
    expect(implementBranch(5, 'csv-writer')).toBe('tolva/build/5-csv-writer');
    expect(openImplementations([pull('tolva/build/5-a'), pull('tolva/build/features-5')])).toBe(1);
  });
});

describe('readyIssues', () => {
  const none = { open: [], closed: [] };

  it.each([
    ['an issue with no dependencies', [planned(21)], none, [21]],
    [
      'one whose dependency is open',
      [planned(21), planned(22, cancel, 'open', { 'csv-writer': 21 })],
      none,
      [21],
    ],
    [
      'one whose dependency is closed',
      [planned(21, csv, 'closed'), planned(22, cancel, 'open', { 'csv-writer': 21 })],
      none,
      [22],
    ],
    ['one whose dependency has no issue', [planned(22, cancel)], none, []],
    [
      'one with an open pull request',
      [planned(21)],
      { open: [pull('tolva/build/5-csv-writer')], closed: [] },
      [],
    ],
    [
      'one whose pull request was closed',
      [planned(21)],
      {
        open: [],
        closed: [{ ...pull('tolva/build/5-csv-writer'), body: '', merged: false, closedAt: '' }],
      },
      [],
    ],
  ])('takes %s', (_name, labeled, pulls, expected) => {
    expect(readyIssues(labeled, pulls).map(({ issue }) => issue.number)).toEqual(expected);
  });

  it('takes none of an idea going back to planning', () => {
    const over = { ...planned(21), labels: [...planned(21).labels, 'tolva:replan'] };
    expect(readyIssues([over, planned(23, { ...csv, key: 'other' })], none)).toEqual([]);
  });

  it('takes only the named idea’s issues', () => {
    expect(readyIssues([planned(21)], none, 6)).toEqual([]);
  });
});

describe('attemptedBefore', () => {
  const issue = planned(21);
  const call = (outcome: string, version: string) =>
    ({ kind: 'agent/task', version, payload: { stage: 'build-implement', outcome } }) as RunEvent;

  it.each([
    ['nothing tried', [], undefined],
    ['a failed call at this version', [call('failed', attemptVersion(issue, 'h1'))], 'failed'],
    ['a failed call on an older head', [call('failed', attemptVersion(issue, 'h0'))], undefined],
    ['a blocked call on an older head', [call('blocked', attemptVersion(issue, 'h0'))], 'blocked'],
    ['a blocked call on older text', [call('blocked', 'old@h1')], undefined],
  ])('stops after %s', (_name, events, outcome) => {
    const reason = attemptedBefore(events, attemptVersion(issue, 'h1'));
    expect(reason === undefined ? undefined : /\((\w+)\)/.exec(reason)?.[1]).toBe(outcome);
  });
});
