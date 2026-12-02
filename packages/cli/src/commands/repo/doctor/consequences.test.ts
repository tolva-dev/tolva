import { describe, expect, it } from 'vitest';
import { consequences, type ToolUser } from './consequences.ts';

const complexity: ToolUser = {
  module: 'complexity',
  optional: true,
  providers: [['tolva-metrics 0.1.0'], ['lizard 1.26.1']],
  alternatives: ['tolva-metrics 0.1.0', 'lizard 1.26.1'],
};
const metrics: ToolUser = {
  module: 'metrics',
  optional: true,
  providers: [[], ['tolva-metrics 0.1.0']],
  alternatives: ['tolva-metrics 0.1.0'],
};
const unused: ToolUser = { module: 'unused', optional: false, providers: [], alternatives: [] };

describe('consequences', () => {
  it.each([
    ['a required tool skips the module', [unused], [], ['unused skipped']],
    [
      'an optional tool with another provider left',
      [complexity],
      ['tolva-metrics 0.1.0'],
      ['optional: complexity runs without it'],
    ],
    [
      'every alternative missing',
      [metrics, complexity],
      ['tolva-metrics 0.1.0', 'lizard 1.26.1'],
      [
        'optional: metrics runs without it',
        'complexity is skipped: it needs one of tolva-metrics 0.1.0, lizard 1.26.1',
      ],
    ],
  ])('%s', (_, users, absent, expected) => {
    expect(consequences(users, new Set(absent))).toEqual(expected);
  });
});
