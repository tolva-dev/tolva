import { describe, expect, it } from 'vitest';
import { answersTo, resolve } from './decisions.ts';
import { asksIdeaDecision, ideaDecision } from './ideas.ts';
import { ideaTopic } from './topics.ts';

describe('asksIdeaDecision', () => {
  it.each([
    ['an untriaged idea', ['tolva:idea'], false],
    ['a triaged idea', ['tolva:idea', 'tolva:triage:in-scope'], true],
    ['a parked idea', ['tolva:idea', 'tolva:triage:bug', 'tolva:parked'], true],
    ['an idea in discussion', ['tolva:idea', 'tolva:triage:in-scope', 'tolva:discussing'], false],
    ['a triage label without the idea label', ['tolva:triage:in-scope'], false],
  ])('%s', (_name, labels, asks) => {
    expect(asksIdeaDecision(labels)).toBe(asks);
  });
});

describe('ideaDecision', () => {
  const triage = { author: 'tolva', body: 'Triage\n\n<!-- tolva:own -->', createdAt: '2026-11-01' };
  const parked = { author: 'tolva', body: 'Parked\n\n<!-- tolva:own -->', createdAt: '2026-11-03' };
  const park = { author: 'owner', body: '/tolva park later', createdAt: '2026-11-02' };
  const discuss = { author: 'owner', body: '/tolva discuss', createdAt: '2026-11-04' };

  it('counts answers written after tolva last spoke on the idea', () => {
    const comments = [triage, park, parked, discuss];
    const decision = ideaDecision(7, comments);
    expect(decision).toEqual({
      topic: 'idea',
      subject: { kind: 'issue', number: 7 },
      since: '2026-11-03',
    });
    const answers = answersTo(ideaTopic, decision, comments, new Set(['owner']));
    expect(answers.valid.map((answer) => answer.verb)).toEqual(['discuss']);
    expect(answers.ignored.map((answer) => answer.because)).toEqual(['before-version']);
    const resolution = resolve(ideaTopic, decision, answers.valid, { now: '2026-11-05' });
    expect(resolution.state).toBe('answered');
  });

  it('counts every answer when tolva never commented', () => {
    const decision = ideaDecision(7, [park]);
    expect(decision).toEqual({ topic: 'idea', subject: { kind: 'issue', number: 7 } });
    expect(answersTo(ideaTopic, decision, [park], new Set(['owner'])).valid).toHaveLength(1);
  });
});
