import { describe, expect, it } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { ideaArgument } from './build-run.ts';
import { buildCommand, type BuildView } from './index.ts';

const render = (view: BuildView) => buildCommand().render?.(view);

describe('stage:build render', () => {
  it.each<[string, BuildView, string]>([
    ['a held run', { base: 'main', ideas: [], held: 'another run' }, 'held: another run'],
    [
      'no ideas',
      { base: 'main', ideas: [] },
      'no ideas in discussion, approved, or to plan on main',
    ],
    [
      'nothing to implement',
      { base: 'main', ideas: [], implemented: [] },
      'no planned issue ready to implement on main',
    ],
    [
      'an implemented issue',
      {
        base: 'main',
        ideas: [],
        implemented: [{ issue: 7, idea: 3, key: 'csv', outcome: 'opened', pull: 9 }],
      },
      'opened #7 (3/csv) pull #9',
    ],
    ['a bare idea', { base: 'main', ideas: [{ number: 4, outcome: 'deferred' }] }, 'deferred #4'],
    [
      'an idea with every detail',
      {
        base: 'main',
        ideas: [
          {
            number: 4,
            outcome: 'round',
            round: 2,
            by: 'ana',
            spec: 'abc',
            pull: 12,
            issues: [5, 6],
            reason: 'asked',
          },
        ],
      },
      'round 2 #4 by @ana (spec abc) pull #12 issues #5 #6: asked',
    ],
  ])('renders %s', (_, view, expected) => {
    expect(render(view)).toBe(expected);
  });
});

describe('ideaArgument', () => {
  const argument = (positionals: string[]) =>
    ideaArgument({ positionals } as unknown as CommandContext);

  it.each<[string[], number | undefined]>([
    [[], undefined],
    [['12'], 12],
    [['#12'], 12],
  ])('reads %j as %s', (positionals, expected) => {
    expect(argument(positionals)).toBe(expected);
  });

  it.each(['abc', '0', '-3', '1.5'])('rejects %s', (value) => {
    expect(() => argument([value])).toThrow(`not an issue number: ${value}`);
  });
});
