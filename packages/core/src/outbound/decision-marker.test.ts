import { describe, expect, it } from 'vitest';
import {
  decisionMarker,
  readDecisionMark,
  withDecisionMark,
  type DecisionMark,
} from './decision-marker.ts';

const asked = '2026-11-30T09:00:00.000Z';

describe('decision marker', () => {
  it.each<DecisionMark>([
    { since: asked, asked },
    { version: '12.5', since: asked, asked },
    { version: '-3', since: '2026-12-01T00:00:00Z', asked, resolved: 'hold' },
    { since: asked, asked, topic: 'suppression' },
  ])('round-trips %j through a body', (mark) => {
    expect(readDecisionMark(`Question\n\n${decisionMarker(mark)}\n<!-- tolva:own -->`)).toEqual(
      mark,
    );
  });

  it.each(['a b', 'x-->', 'a=b'])('rejects the version %j', (version) => {
    expect(() => decisionMarker({ version, since: asked, asked })).toThrow('Invalid decision');
  });

  it.each([
    'no marker',
    '<!-- tolva:decision -->',
    `<!-- tolva:decision since=${asked} -->`,
    `<!-- tolva:decision asked=${asked} -->`,
  ])('reads nothing from %j', (text) => {
    expect(readDecisionMark(text)).toBeUndefined();
  });

  it('replaces the marker in place, or appends one to a body without it', () => {
    const mark = { since: asked, asked, resolved: 'accept' };
    const body = `Q\n\n${decisionMarker({ since: asked, asked })}\n\nrest`;
    expect(withDecisionMark(body, mark)).toBe(`Q\n\n${decisionMarker(mark)}\n\nrest`);
    expect(withDecisionMark('Q', mark)).toBe(`Q\n\n${decisionMarker(mark)}`);
  });
});
