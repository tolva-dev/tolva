import { describe, expect, it } from 'vitest';
import type { TriageResult } from './verdict.ts';
import { triageComment, triageWrites } from './writes.ts';

const result: TriageResult = {
  classification: 'in-scope',
  duplicateOf: null,
  reproduction: null,
  rationale: 'It serves traders at the terminal.',
};

describe('triageComment', () => {
  it.each<[string, Partial<TriageResult>, string]>([
    ['an in-scope idea', {}, '**Triage: In scope**'],
    ['a non-goal', { classification: 'non-goal' }, '**Triage: A non-goal**'],
    ['a duplicate', { classification: 'duplicate', duplicateOf: 4 }, 'A duplicate of #4'],
    ['a bug', { classification: 'bug', reproduction: '1. run it' }, 'Reproduction:\n\n1. run it'],
  ])('states %s', (_name, change, expected) => {
    expect(triageComment({ ...result, ...change })).toContain(expected);
  });

  it('starts no work and tells the owner how to answer', () => {
    const comment = triageComment(result);
    expect(comment).toContain('It serves traders at the terminal.');
    expect(comment).toContain('`/tolva discuss [reason]`');
    expect(comment).toContain('`/tolva drop [reason]`');
  });
});

describe('triageWrites', () => {
  it('comments, then labels, as tolva, guarded by the labels it read', () => {
    const idea = {
      number: 7,
      url: 'u',
      title: 't',
      body: '',
      labels: ['tolva:idea'],
      state: 'open' as const,
    };
    const writes = triageWrites(idea, { ...result, classification: 'non-goal' });
    expect(writes.map((write) => [write.kind, write.payload])).toEqual([
      ['summary-comment', { marker: 'triage', body: expect.stringContaining('non-goal') }],
      ['label', { add: ['tolva:triage:non-goal'], remove: [] }],
    ]);
    expect(writes.every((write) => write.expected.labels === idea.labels)).toBe(true);
    expect(writes[0]?.source).toEqual({ command: 'repo:triage' });
  });
});
