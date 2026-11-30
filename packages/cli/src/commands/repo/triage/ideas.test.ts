import type { Issue } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { isTriaged, splitRun, untriagedIdeas } from './ideas.ts';

function idea(number: number, labels: string[] = ['tolva:idea'], state: Issue['state'] = 'open') {
  return { number, url: `u/${number}`, title: `idea ${number}`, body: '', labels, state };
}

describe('isTriaged', () => {
  it.each([
    ['an idea with no triage label', ['tolva:idea'], false],
    ['an idea with a triage label', ['tolva:idea', 'tolva:triage:non-goal'], true],
    ['an idea already in discussion', ['tolva:discussing'], true],
    ['a look-alike label', ['tolva:triage'], false],
  ])('%s', (_name, labels, triaged) => {
    expect(isTriaged(idea(1, labels))).toBe(triaged);
  });
});

describe('untriagedIdeas', () => {
  it('keeps open untriaged ideas, oldest first', () => {
    const ideas = [
      idea(7),
      idea(3),
      idea(5, ['tolva:idea', 'tolva:triage:bug']),
      idea(2, ['tolva:idea'], 'closed'),
    ];
    expect(untriagedIdeas(ideas).map((each) => each.number)).toEqual([3, 7]);
  });
});

describe('splitRun', () => {
  it('triages up to the limit now and leaves the rest', () => {
    const { now, later } = splitRun([idea(1), idea(2), idea(3)], 2);
    expect([now.map((each) => each.number), later.map((each) => each.number)]).toEqual([
      [1, 2],
      [3],
    ]);
  });
});
