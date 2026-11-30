import { describe, expect, it } from 'vitest';
import { answersTo, resolve } from './decisions.ts';
import { asksSpecDecision, isDiscussing, specDecision } from './specs.ts';
import { specTopic } from './topics.ts';

const summary = (mark: string) =>
  `<!-- tolva:discussion ${mark} -->\nSummary\n<!-- tolva:discussion-end -->\n\nIdea`;

describe('isDiscussing', () => {
  it.each([
    ['an idea in discussion', ['tolva:idea', 'tolva:discussing'], true],
    ['a parked discussion', ['tolva:discussing', 'tolva:parked'], false],
    ['an approved spec', ['tolva:discussing', 'tolva:spec-approved'], false],
    ['a triaged idea', ['tolva:idea', 'tolva:triage:in-scope'], false],
  ])('%s', (_name, labels, discussing) => {
    expect(isDiscussing(labels)).toBe(discussing);
  });
});

describe('asksSpecDecision', () => {
  it.each([
    ['before the first round', 'Idea', false],
    ['after a round', summary('round=1'), true],
  ])('%s', (_name, body, asks) => {
    expect(asksSpecDecision(['tolva:discussing'], body)).toBe(asks);
  });
});

describe('specDecision', () => {
  const round = { author: 'tolva', body: 'Round 1\n\n<!-- tolva:own -->', createdAt: '2026-11-02' };
  const early = { author: 'owner', body: '/tolva approve', createdAt: '2026-11-01' };
  const approve = { author: 'owner', body: '/tolva approve looks right', createdAt: '2026-11-03' };

  it('binds answers to the spec revision and counts those after the last round', () => {
    const comments = [early, round, approve];
    const decision = specDecision(7, summary('round=1 spec=ab12'), comments);
    expect(decision).toEqual({
      topic: 'spec',
      subject: { kind: 'issue', number: 7 },
      version: 'ab12',
      since: '2026-11-02',
    });
    const answers = answersTo(specTopic, decision, comments, new Set(['owner']));
    expect(answers.valid).toMatchObject([{ verb: 'approve', reason: 'looks right' }]);
    expect(answers.ignored.map((answer) => answer.because)).toEqual(['before-version']);
    const resolution = resolve(specTopic, decision, answers.valid, {
      now: '2026-11-04',
      version: 'ab12',
    });
    expect(resolution.state).toBe('answered');
  });

  it('takes the first word of `choose` as the option', () => {
    const choose = {
      author: 'owner',
      body: '/tolva choose 1b CSV is enough',
      createdAt: '2026-11-03',
    };
    const decision = specDecision(7, summary('round=1'), [round, choose]);
    const answers = answersTo(specTopic, decision, [round, choose], new Set(['owner']));
    expect(answers.valid).toMatchObject([
      { verb: 'choose', argument: '1b', reason: 'CSV is enough' },
    ]);
  });
});
