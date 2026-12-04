import { describe, expect, it } from 'vitest';
import type { IdeaAnswer } from './answers.ts';
import { triageCommand, type TriageView } from './index.ts';
import type { IdeaTriage } from './triage.ts';

const render = (answers: IdeaAnswer[], ideas: IdeaTriage[]) =>
  triageCommand().render({ base: 'main', answers, ideas } satisfies TriageView);

describe('triageCommand render', () => {
  it('says there was nothing to triage', () => {
    expect(render([], [])).toBe('no ideas to triage on main');
  });

  it.each<[string, IdeaAnswer, string]>([
    [
      'without a reason',
      { number: 1, verb: 'park', by: 'o', outcome: 'parked' },
      'parked #1: park by @o',
    ],
    [
      'with the reason a write was deferred',
      { number: 2, verb: 'drop', by: 'o', outcome: 'deferred', reason: 'stale' },
      'deferred #2: drop by @o (stale)',
    ],
  ])('describes an applied answer %s', (_name, answer, line) => {
    expect(render([answer], [])).toBe(line);
  });

  it.each<[string, IdeaTriage, string]>([
    ['a deferred idea', { number: 3, outcome: 'deferred' }, 'deferred #3'],
    [
      'a classified idea',
      { number: 4, outcome: 'triaged', classification: 'in-scope' },
      'triaged #4: in-scope',
    ],
    [
      'a duplicate',
      { number: 5, outcome: 'triaged', classification: 'duplicate', duplicateOf: 2 },
      'triaged #5: duplicate of #2',
    ],
    [
      'a failure with its reason',
      { number: 6, outcome: 'failed', reason: 'no agent' },
      'failed #6 (no agent)',
    ],
  ])('describes %s', (_name, idea, line) => {
    expect(render([], [idea])).toBe(line);
  });

  it('lists answers before triaged ideas', () => {
    const answer: IdeaAnswer = { number: 1, verb: 'discuss', by: 'o', outcome: 'discussing' };
    expect(render([answer], [{ number: 2, outcome: 'skipped' }])).toBe(
      'discussing #1: discuss by @o\nskipped #2',
    );
  });
});
