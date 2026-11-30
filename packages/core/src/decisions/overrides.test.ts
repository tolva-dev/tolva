import { describe, expect, it } from 'vitest';
import { overridesOf } from './overrides.ts';
import { topicOf } from './topics.ts';

describe('overridesOf', () => {
  it('turns answers into overrides for the head', () => {
    const answers = [
      { verb: 'accept', argument: 'fp1', by: 'o', at: 't' },
      { verb: 'reject', reason: 'too wide', by: 'o', at: 't' },
    ];
    expect(overridesOf({ state: 'answered', answers }, 'h1')).toEqual([
      { head: 'h1', action: 'accept', fingerprint: 'fp1', by: 'o', at: 't' },
      { head: 'h1', action: 'reject', reason: 'too wide', by: 'o', at: 't' },
    ]);
  });

  it('gives none until the decision is answered', () => {
    expect(overridesOf({ state: 'open' }, 'h1')).toEqual([]);
    expect(overridesOf({ state: 'superseded' }, 'h1')).toEqual([]);
  });
});

describe('topicOf', () => {
  it('finds registered topics after the built-in ones, which they never replace', () => {
    const topic = (id: string) => ({
      id,
      options: [],
      answeredBy: 'owners' as const,
      default: { verb: 'wait' },
    });
    const [shadow, release] = [topic('verdict'), topic('acme:release')];
    expect(topicOf('verdict', [shadow])?.answeredBy).toBe('writers');
    expect(topicOf('acme:release', [shadow, release])).toBe(release);
    expect(topicOf('acme:release')).toBeUndefined();
  });

  it.each([
    ['breach', ['accept', 'hold', 'wait'], { verb: 'wait' }],
    ['suppression', ['accept', 'reject'], { verb: 'reject', afterDays: 14 }],
  ])('registers %s with its options and default', (id, verbs, fallback) => {
    const topic = topicOf(id);
    expect(topic?.options.map((option) => option.verb)).toEqual(verbs);
    expect(topic?.default).toEqual(fallback);
    expect(topic?.answeredBy).toBe('writers');
  });
});
