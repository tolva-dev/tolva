import { describe, expect, it } from 'vitest';
import type { OpenEntry } from './live.ts';
import { renderDecisions } from './render.ts';

const entry = {
  ...{ repo: 'o/r', number: 7, topic: 'verdict', askedAt: 'then', question: 'Accept?' },
  choices: [
    { verb: 'accept', argument: true },
    { verb: 'reject', argument: false },
  ],
  live: 'unchecked',
  note: 'no forge',
} as OpenEntry;

describe('renderDecisions', () => {
  it('shows each decision with the verbs stage:decide takes', () => {
    expect(renderDecisions({ decisions: [entry] }).split('\n')).toEqual([
      'o/r#7 verdict (asked then)',
      '  Accept?',
      '  answer: tolva stage:decide 7 accept [argument] | reject',
      '  not checked on the forge: no forge',
    ]);
  });

  it('says when nothing waits', () => {
    expect(renderDecisions({ decisions: [] })).toBe('No decision waits for the owner.');
  });
});
