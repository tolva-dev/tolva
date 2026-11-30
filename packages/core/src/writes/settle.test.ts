import { describe, expect, it } from 'vitest';
import { settleWrite } from './settle.ts';
import { writeOf } from './writes.fixtures.ts';

const decision = { since: 's', asked: 'a', resolved: 'accept' };
const body = 'question\n\n<!-- tolva:decision since=s asked=a -->\n\n<!-- tolva:own -->';

describe('settleWrite', () => {
  it('rewrites only the decision marker of the re-read body', () => {
    const write = writeOf('issue-update', { fingerprint: 'decision/x', labels: [], decision });
    expect(settleWrite(write, { body }).payload).toMatchObject({
      body: 'question\n\n<!-- tolva:decision since=s asked=a resolved=accept -->\n\n<!-- tolva:own -->',
    });
  });

  it.each([
    [
      'with a body of its own',
      writeOf('issue-update', { fingerprint: 'f', body: 'b', labels: [], decision }),
    ],
    ['without a decision', writeOf('issue-update', { fingerprint: 'f', labels: ['x'] })],
    ['of another kind', writeOf('comment', { body: 'b' })],
  ])('leaves a write %s as it is', (_, write) => {
    expect(settleWrite(write, { body })).toBe(write);
  });
});
