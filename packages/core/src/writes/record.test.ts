import { describe, expect, it } from 'vitest';
import { parseRunEvent } from '../events/run-event.ts';
import { continues, writeEffect, writeEvent, type WriteRecord } from './record.ts';
import { writeOf } from './writes.fixtures.ts';

const status = writeOf('status', {
  sha: 'abcdef123',
  context: 'c',
  state: 'success',
  description: 'd',
});
const comment = writeOf('summary-comment', { marker: 'verify', body: 'b' });
const created = writeOf(
  'issue-create',
  { fingerprint: 'ledger/rule/x', title: 't', body: 'b', labels: [] },
  { subject: { kind: 'repository' }, expected: {} },
);

const opened = writeOf(
  'pull-open',
  { branch: 'tolva/learn/improve', base: 'main', title: 't', body: 'b' },
  { subject: { kind: 'repository' }, expected: {} },
);

describe('writeEffect', () => {
  it.each<[string, WriteRecord, unknown]>([
    [
      'an opened pull request by its branch',
      { write: opened, outcome: 'applied', ref: 'https://x/pull/3', number: 3 },
      {
        kind: 'pull-request',
        target: 'tolva/learn/improve',
        applied: true,
        ref: 'https://x/pull/3',
      },
    ],
    [
      'an applied status',
      { write: status, outcome: 'applied' },
      { kind: 'status', target: '#5@abcdef1', applied: true, ref: 'success' },
    ],
    [
      'an applied check run by its conclusion',
      {
        write: writeOf('check-run', {
          ...{ sha: 'abcdef123', name: 'c', conclusion: 'neutral', title: 't', summary: 's' },
          annotations: [],
        }),
        outcome: 'applied',
        ref: 'https://x/runs/1',
      },
      { kind: 'check-run', target: '#5@abcdef1', applied: true, ref: 'neutral' },
    ],
    [
      'a summary comment as a comment',
      { write: comment, outcome: 'applied', ref: 'https://x/1' },
      { kind: 'comment', target: '#5', applied: true, ref: 'https://x/1' },
    ],
    [
      'a dry run',
      { write: comment, outcome: 'dry-run' },
      { kind: 'comment', target: '#5', applied: false },
    ],
    [
      'a created issue by number',
      { write: created, outcome: 'applied', number: 9 },
      { kind: 'open-issue', target: '#9', applied: true, ref: 'ledger/rule/x' },
    ],
    [
      'an issue not created yet by fingerprint',
      { write: created, outcome: 'dry-run' },
      { kind: 'open-issue', target: 'ledger/rule/x', applied: false, ref: 'ledger/rule/x' },
    ],
  ])('shows %s', (_, record, effect) => {
    expect(writeEffect(record)).toEqual(effect);
  });
});

describe('writeEvent', () => {
  it('records a valid write event without the observed body', () => {
    const record: WriteRecord = {
      write: status,
      outcome: 'stale',
      identity: 'user:gh',
      reason: 'head moved to h2',
      observed: { head: 'h2', body: 'long' },
    };
    const draft = writeEvent('o/r', record);
    expect(draft).toMatchObject({ subject: { kind: 'pull', number: 5 }, version: 'h1' });
    expect(draft.payload).toMatchObject({
      kind: 'status',
      outcome: 'stale',
      observed: { head: 'h2' },
    });
    const event = { ...draft, id: 'i', run: 'r', at: '2026-11-30T00:00:00Z', v: 1 };
    expect(parseRunEvent(event).payload).not.toHaveProperty('observed.body');
  });

  it('records the number a create opened', () => {
    const draft = writeEvent('o/r', { write: opened, outcome: 'applied', number: 12, ref: 'u' });
    expect(draft.payload).toMatchObject({ kind: 'pull-open', number: 12, ref: 'u' });
  });
});

describe('continues', () => {
  it.each([
    ['applied', true],
    ['unchanged', true],
    ['dry-run', true],
    ['stale', false],
    ['held', false],
    ['failed', false],
  ] as const)('after %s: %s', (outcome, result) => {
    expect(continues(outcome)).toBe(result);
  });
});
