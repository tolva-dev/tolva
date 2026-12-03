import { describe, expect, it } from 'vitest';
import { discussionMarker, readDiscussion, withDiscussion } from './discussion.ts';

const block = (mark: string, summary: string) =>
  `<!-- tolva:discussion ${mark} -->\n${summary}\n<!-- tolva:discussion-end -->`;

describe('readDiscussion', () => {
  it.each([
    ['a body without a summary', 'Export orders.', { summary: '', text: 'Export orders.' }],
    [
      'a summary before the person’s text',
      `${block('round=2 spec=ab12', 'Decided: CSV')}\n\nExport orders.`,
      { mark: { round: 2, spec: 'ab12' }, summary: 'Decided: CSV', text: 'Export orders.' },
    ],
    [
      'a summary with a spec and a plan',
      `${block('round=2 spec=ab12 plan=cd34', 'Planned')}\n\nExport orders.`,
      {
        mark: { round: 2, spec: 'ab12', plan: 'cd34' },
        summary: 'Planned',
        text: 'Export orders.',
      },
    ],
    [
      'a summary without a spec',
      `${block('round=1', 'Asked')}\n\nExport orders.`,
      { mark: { round: 1 }, summary: 'Asked', text: 'Export orders.' },
    ],
    [
      'a summary whose end marker was deleted',
      '<!-- tolva:discussion round=3 -->\nAsked\n\nExport orders.',
      { mark: { round: 3 }, summary: '', text: 'Asked\n\nExport orders.' },
    ],
    [
      'a mark that is not a round',
      `${block('round=x', 'Asked')}\n\nExport.`,
      { summary: 'Asked', text: 'Export.' },
    ],
  ])('%s', (_name, body, expected) => {
    expect(readDiscussion(body)).toEqual(expected);
  });
});

describe('withDiscussion', () => {
  it('puts the summary first and keeps the person’s text as written', () => {
    const body = withDiscussion('Export <!-- a note --> orders.', { round: 1 }, 'Asked');
    expect(body).toBe(`${block('round=1', 'Asked')}\n\nExport <!-- a note --> orders.`);
  });

  it('replaces only the summary of a later round', () => {
    const first = withDiscussion('Export orders.', { round: 1 }, 'Asked');
    const second = withDiscussion(first, { round: 2, spec: 'c0ffee' }, 'Drafted');
    expect(second).toBe(`${block('round=2 spec=c0ffee', 'Drafted')}\n\nExport orders.`);
  });
});

describe('discussionMarker', () => {
  it('writes the spec before the plan', () => {
    expect(discussionMarker({ round: 2, spec: 'ab12', plan: 'cd34' })).toBe(
      '<!-- tolva:discussion round=2 spec=ab12 plan=cd34 -->',
    );
  });

  it.each([
    [{ round: -1 }],
    [{ round: 1.5 }],
    [{ round: 1, spec: 'not hex' }],
    [{ round: 1, plan: 'not hex' }],
  ])('refuses %o', (mark) => {
    expect(() => discussionMarker(mark)).toThrow();
  });
});
