import { describe, expect, it } from 'vitest';
import { bodies, copilotComment } from './copilot.fixtures.ts';
import { findingOf, severityOf } from './findings.ts';

// The comment bodies are fabricated from Copilot's public comment format; see copilot.fixtures.ts.

describe('severityOf', () => {
  it.each([
    [bodies.bug, 'high'],
    [bodies.nitpick, 'low'],
    [bodies.plain, 'medium'],
    [bodies.naming, 'low'],
    ['This query interpolates `name` directly, which allows SQL injection.', 'high'],
    ['[nitpick] This can crash on empty input.', 'low'],
  ] as const)('rates %j as %s', (prose, severity) => {
    expect(severityOf(prose)).toBe(severity);
  });
});

describe('findingOf', () => {
  it('takes the first sentence as the title and the prose without code as the reasoning', () => {
    expect(findingOf(copilotComment(bodies.bug))).toEqual([
      {
        path: 'src/worker/retry.ts',
        line: 27,
        severity: 'high',
        title:
          'The retry condition is inverted: `shouldRetry` returns true once `attempts` exceeds `maxAttempts`, so failed jobs are...',
        reasoning:
          'The retry condition is inverted: `shouldRetry` returns true once `attempts` exceeds `maxAttempts`, so failed jobs are retried forever.',
      },
    ]);
  });

  it('drops the nitpick tag from the title', () => {
    expect(findingOf(copilotComment(bodies.nitpick))[0]).toMatchObject({
      severity: 'low',
      title: 'Consider extracting the backoff delay into a named constant.',
    });
  });

  it('skips a comment that is only a suggestion', () => {
    expect(findingOf(copilotComment(bodies.suggestionOnly))).toEqual([]);
  });
});
