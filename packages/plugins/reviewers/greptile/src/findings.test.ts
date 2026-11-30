import { describe, expect, it } from 'vitest';
import { findingOf, severityOf } from './findings.ts';
import { bodies, greptileComment } from './greptile.fixtures.ts';

// The comment bodies are fabricated from Greptile's public comment format; see greptile.fixtures.ts.

describe('severityOf', () => {
  it.each([
    [bodies.p1, 'high'],
    [bodies.p2, 'medium'],
    [bodies.p3, 'low'],
    [bodies.syntax, 'high'],
    [bodies.logic, 'medium'],
    [bodies.style, 'low'],
    [bodies.plain, 'medium'],
  ] as const)('rates %j as %s', (body, severity) => {
    expect(severityOf(body)).toBe(severity);
  });
});

describe('findingOf', () => {
  it('takes the bold heading after the badge as the title', () => {
    expect(findingOf(greptileComment(bodies.p1))).toEqual([
      {
        path: 'src/users/handler.ts',
        line: 14,
        severity: 'high',
        title: 'Unchecked `null` from `findUser`',
        reasoning:
          '`findUser` returns `null` for an unknown id, but `user.email` is read unconditionally, so the handler throws for unknown ids.',
      },
    ]);
  });

  it('takes the first sentence after an older prefix as the title', () => {
    expect(findingOf(greptileComment(bodies.logic))[0]).toMatchObject({
      severity: 'medium',
      title: 'The comparison uses `<=`, so the last page is fetched twice.',
      reasoning: 'The comparison uses `<=`, so the last page is fetched twice. Use `<` instead.',
    });
  });

  it('drops HTML tags but keeps comparison operators', () => {
    const body = '<b>P2</b> Values <script>x</script>below `a <= b` and `c < d` are skipped.';
    expect(findingOf(greptileComment(body))[0]?.reasoning).toBe(
      'P2 Values xbelow `a <= b` and `c < d` are skipped.',
    );
  });

  it('skips a comment with no text', () => {
    expect(findingOf(greptileComment('```suggestion\nconst x = 1;\n```'))).toEqual([]);
  });
});
