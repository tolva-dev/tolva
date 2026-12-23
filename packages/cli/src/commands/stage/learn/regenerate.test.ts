import { describe, expect, it } from 'vitest';
import { regeneratedConfig } from './regenerate.ts';

const base = 'improve:\n  wip: 6\nrevise:\n  test: pnpm test && pnpm lint\n';
const ours =
  'improve:\n  wip: 6\n  ignore:\n    - rule: a/b\nrevise:\n  test: pnpm test &&\n    pnpm lint\n';
const theirs =
  'improve:\n  wip: 6\n  budgets:\n    coverage: 2\nrevise:\n  test: pnpm test && pnpm lint\n';

describe('regeneratedConfig', () => {
  it.each([
    [
      'adds the entries the head added to the new base, keeping its lines',
      { base, ours, theirs },
      'improve:\n  wip: 6\n  budgets:\n    coverage: 2\n  ignore:\n    - rule: a/b\nrevise:\n  test: pnpm test && pnpm lint\n',
    ],
    [
      'takes the new base as it is when it has the entries already',
      {
        base,
        ours,
        theirs: theirs.replace('  budgets:', '  ignore:\n    - rule: a/b\n  budgets:'),
      },
      theirs.replace('  budgets:', '  ignore:\n    - rule: a/b\n  budgets:'),
    ],
    [
      'starts from a config the merge base did not have',
      { base: undefined, ours: 'improve:\n  ignore:\n    - rule: a/b\n', theirs },
      'improve:\n  wip: 6\n  budgets:\n    coverage: 2\n  ignore:\n    - rule: a/b\nrevise:\n  test: pnpm test && pnpm lint\n',
    ],
  ])('%s', (_, sides, expected) => {
    expect(regeneratedConfig(sides)).toBe(expected);
  });

  it.each([
    ['the head changed another setting', { base, ours: ours.replace('wip: 6', 'wip: 2'), theirs }],
    ['the head removed an entry', { base: ours, ours: base, theirs }],
    ['a side does not parse', { base, ours, theirs: 'improve: [\n' }],
  ])('leaves the conflict to a person when %s', (_, sides) => {
    expect(regeneratedConfig(sides)).toBeUndefined();
  });
});
