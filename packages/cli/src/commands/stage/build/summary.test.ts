import { describe, expect, it } from 'vitest';
import { namedPaths } from './context.ts';
import { roundDue } from './ideas.ts';
import { choiceToken, decisionsIn, decisionsSoFar, runningSummary } from './summary.ts';

const result = {
  summary: 's',
  questions: [{ id: 'q', text: 'Which format?', options: ['CSV', 'JSON'] }],
  specDraft: null,
  decisionsRecorded: [],
};

describe('runningSummary', () => {
  it('lists decisions, questions with their tokens, and no draft yet', () => {
    const summary = runningSummary(2, ['Orders only'], result, undefined);
    expect(summary).toBe(
      [
        '**Build discussion** · round 2 · waiting for the owners',
        '**Decisions made**',
        '- Orders only',
        '**Open questions**',
        '1. Which format?\n   - `1a`: CSV\n   - `1b`: JSON',
        '**Spec draft**',
        '_None yet._',
      ].join('\n\n'),
    );
    expect(decisionsIn(summary)).toEqual(['Orders only']);
  });
});

describe('decisionsIn', () => {
  it.each([
    ['no summary', '', []],
    ['none yet', '**Decisions made**\n\n_None yet._\n\n**Open questions**', []],
    ['two', '**Decisions made**\n\n- a\n- b\n\n**Open questions**\n\n- c', ['a', 'b']],
  ])('%s', (_name, summary, decisions) => {
    expect(decisionsIn(summary)).toEqual(decisions);
  });
});

describe('decisionsSoFar', () => {
  it('keeps earlier decisions first and adds only new ones', () => {
    expect(decisionsSoFar(['a', 'b'], ['b', ' c ', ''])).toEqual(['a', 'b', 'c']);
  });
});

describe('choiceToken', () => {
  it.each([
    [0, 0, '1a'],
    [1, 2, '2c'],
  ])('question %i option %i is %s', (question, option, token) => {
    expect(choiceToken(question, option)).toBe(token);
  });
});

describe('namedPaths', () => {
  it.each([
    ['a path in code', 'See `src/orders/export.ts`.', ['src/orders/export.ts']],
    [
      'a file and a folder',
      'Touch README.md and docs/design, please',
      ['README.md', 'docs/design'],
    ],
    ['plain words and a URL', 'Export orders, see https://example.com/x', []],
  ])('%s', (_name, text, paths) => {
    expect(namedPaths(text)).toEqual(paths);
  });
});

describe('roundDue', () => {
  const idea = (body: string) => ({
    number: 5,
    url: 'u',
    title: 't',
    body,
    labels: ['tolva:discussing'],
    state: 'open' as const,
  });
  const after = '<!-- tolva:discussion round=1 -->\ns\n<!-- tolva:discussion-end -->\n\nIdea';
  const own = { author: 'tolva', body: 'Round\n\n<!-- tolva:own -->', createdAt: '2026-11-02' };
  const reply = (author: string) => ({ author, body: 'CSV', createdAt: '2026-11-03' });

  it.each([
    ['before the first round', idea('Idea'), [], true],
    ['after a round with no reply', idea(after), [own], false],
    ['after a reply from someone who may decide', idea(after), [own, reply('owner')], true],
    ['after a reply from anyone else', idea(after), [own, reply('guest')], false],
  ])('%s', (_name, issue, comments, due) => {
    expect(roundDue(issue, comments, new Set(['owner']))).toBe(due);
  });
});
