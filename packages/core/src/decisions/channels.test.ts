import { describe, expect, it } from 'vitest';
import { answerCommand, decisionFingerprint, outcomeOf, topicInFingerprint } from './channels.ts';
import { verdictTopic } from './overrides.ts';

const by = { by: 'owner', at: '2026-11-30T11:00:00Z' };

describe('decisionFingerprint', () => {
  it('names the topic and round-trips through topicInFingerprint', () => {
    const value = decisionFingerprint({ topic: 'breach', subject: { kind: 'issue', number: 9 } });
    expect(value).toMatch(/^decision\/breach\/[0-9a-f]{16}$/);
    expect(topicInFingerprint(value)).toBe('breach');
  });

  it.each([['ledger/rule/secrets/leak'], ['decision/breach'], ['decision//abc'], ['']])(
    'finds no topic in %j',
    (value) => expect(topicInFingerprint(value)).toBeUndefined(),
  );
});

describe('answerCommand', () => {
  it.each([
    ['accept', ['9f2c'], '/tolva accept 9f2c'],
    ['reject', ['too', ' big'], '/tolva reject too big'],
    ['reject', ['hide <!-- tolva:own --> this'], '/tolva reject hide this'],
    ['approve', [], undefined],
  ])('turns %s %j into %j', (verb, words, expected) => {
    expect(answerCommand(verdictTopic, verb, words)).toBe(expected);
  });
});

describe('outcomeOf', () => {
  it('finds the matching answer that counted', () => {
    const answer = { verb: 'accept', argument: 'fp', reason: 'fine', ...by };
    expect(outcomeOf({ valid: [answer], ignored: [] }, '/tolva accept fp fine')).toEqual({
      counted: true,
      answer,
    });
  });

  it('prefers the latest of a counted and an ignored match', () => {
    const ignored = { verb: 'reject', ...by, by: 'drive-by', because: 'no-authority' as const };
    const valid = { verb: 'reject', ...by, at: '2026-11-30T10:00:00Z' };
    expect(outcomeOf({ valid: [valid], ignored: [ignored] }, '/tolva reject')).toEqual({
      counted: false,
      answer: ignored,
    });
  });

  it('is undefined when the answer is not seen yet', () => {
    expect(outcomeOf({ valid: [], ignored: [] }, '/tolva reject')).toBeUndefined();
  });
});
