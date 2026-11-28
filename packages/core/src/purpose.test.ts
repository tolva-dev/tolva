import { describe, expect, it } from 'vitest';
import { parsePurpose } from './purpose.ts';

const purpose = `# Purpose

A CLI for trading from the terminal.

## Users and use

Individual traders.

## Qualities

- security: critical # never regress
- performance: low
- maintainability: normal

## Non-goals

A GUI.
`;

describe('parsePurpose', () => {
  it('reads the summary, sections, and quality weights with aliases', () => {
    const parsed = parsePurpose(purpose);
    expect(parsed.summary).toBe('A CLI for trading from the terminal.');
    expect(parsed.sections['Non-goals']).toBe('A GUI.');
    expect(parsed.weights).toEqual({
      security: 'critical',
      'performance-efficiency': 'low',
      maintainability: 'normal',
    });
    expect(parsed.issues).toEqual([]);
  });

  it('reports missing sections, unknown qualities, and unknown weights', () => {
    const parsed = parsePurpose(
      '# Purpose\n\nx\n\n## Qualities\n\n- speed: high\n- security: extreme\n',
    );
    expect(parsed.issues).toEqual([
      'missing section "Users and use"',
      'missing section "Non-goals"',
      'unknown quality "speed"',
      'unknown weight "extreme" for security',
    ]);
    expect(parsed.weights).toEqual({});
  });
});
