import { discussingLabel, featuresGoalLabel, parkedLabel, plannedLabel } from '@tolva/core';
import type { Issue, IssueState } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { discussedIdeas, goalIdeas } from './ideas.ts';

const idea = (number: number, labels: string[], state: IssueState = 'open'): Issue => ({
  number,
  url: `https://github.com/o/r/issues/${number}`,
  title: `Idea ${number}`,
  body: '',
  labels,
  state,
});
const open = [
  idea(9, [discussingLabel, featuresGoalLabel]),
  idea(3, [discussingLabel, featuresGoalLabel]),
  idea(5, [discussingLabel, parkedLabel, featuresGoalLabel, plannedLabel]),
  idea(7, [discussingLabel, featuresGoalLabel], 'closed'),
  idea(1, []),
];
const numbers = (ideas: Issue[]) => ideas.map((each) => each.number);

describe('discussedIdeas', () => {
  it.each([
    [undefined, [3, 9]],
    [9, [9]],
    [5, []],
  ])('lists the open discussed ideas oldest first, only %s when named', (only, expected) => {
    expect(numbers(discussedIdeas(open, only))).toEqual(expected);
  });
});

describe('goalIdeas', () => {
  it.each([
    [undefined, [3, 9]],
    [3, [3]],
    [5, []],
  ])('lists the open unplanned goal ideas oldest first, only %s when named', (only, expected) => {
    expect(numbers(goalIdeas(open, only))).toEqual(expected);
  });
});
