import { describe, expect, it } from 'vitest';
import { headMarks } from './marks.ts';

const none = { revisedThisHead: false, blockedThisHead: false, updatedThisHead: false };

describe('headMarks', () => {
  it.each([
    ['nothing', [], 'b2', none],
    [
      'an attempt on this base',
      ['<!-- tolva:revise h1 base=b2 -->'],
      'b2',
      { revisedThisHead: true },
    ],
    ['an attempt on an older base', ['<!-- tolva:revise h1 base=b1 -->'], 'b2', none],
    ['an attempt before bases were recorded', ['<!-- tolva:revise h1 -->'], 'b2', none],
    [
      'a block on this base',
      ['<!-- tolva:revise-blocked h1 base=b2 -->'],
      'b2',
      { blockedThisHead: true },
    ],
    ['a block before bases were recorded', ['<!-- tolva:revise-blocked h1 -->'], 'b2', none],
    [
      'a base brought in',
      ['<!-- tolva:revise-update h1 base=b2 -->'],
      'b2',
      { updatedThisHead: true },
    ],
    ['another head', ['<!-- tolva:revise h0 base=b2 -->'], 'b2', none],
    [
      'a bot rebase request, keyed by the head alone',
      ['<!-- tolva:revise h1 -->'],
      undefined,
      { revisedThisHead: true },
    ],
  ])('reads %s', (_name, texts, base, expected) => {
    expect(headMarks(texts, 'h1', base)).toEqual({ ...none, ...expected });
  });
});
