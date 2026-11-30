import { workItem, type WorkKind, type WorkSubject } from '@tolva/core';
import type { ChangeTrigger } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { commandRun, pull } from './daemon.fixtures.ts';
import { historyOf } from './history.ts';
import { commandTimes, scopeOf, triggerOf } from './scope.ts';

const pulls = [1, 2, 5].map((number) => ({ number, headSha: 'h', headRef: 'x', draft: false }));
const history = historyOf([commandRun('stage:land', pull(5), 't1', { ahead: 1 })]);
const repository = { kind: 'repository' as const };

function item(kind: WorkKind, subject: WorkSubject) {
  return workItem({
    repo: 'o/r',
    subject,
    kind,
    version: 'h',
    facts: {},
    source: { trigger: 'sweep' },
  });
}

const comment = (number: number, body: string): ChangeTrigger => ({
  kind: 'comment',
  number,
  body,
  at: '2026-11-30T10:00:00Z',
});

describe('scopeOf', () => {
  it.each<[string, ChangeTrigger[], ReturnType<typeof item>, string | undefined]>([
    [
      'an updated pull request',
      [{ kind: 'pull-updated', number: 1, head: false }],
      item('review', pull(1)),
      'pull-updated',
    ],
    [
      'a new head',
      [{ kind: 'pull-updated', number: 1, head: true }],
      item('merge', pull(1)),
      'new-head',
    ],
    [
      'finished checks',
      [{ kind: 'checks-completed', number: 2 }],
      item('merge', pull(2)),
      'check-completed',
    ],
    [
      'another pull request',
      [{ kind: 'checks-completed', number: 2 }],
      item('merge', pull(1)),
      undefined,
    ],
    [
      'a command on a pull request',
      [comment(1, '/tolva accept fp')],
      item('review', pull(1)),
      'command',
    ],
    ['a plain comment', [comment(1, 'thanks')], item('review', pull(1)), undefined],
    [
      'a command on a decision issue',
      [comment(9, '/tolva wait')],
      item('decision', repository),
      'command',
    ],
    [
      'triage, for an answer on an idea',
      [comment(9, '/tolva discuss')],
      item('triage', repository),
      'command',
    ],
    [
      'a Build round, for a reply on an issue',
      [comment(9, 'CSV, please')],
      item('build-round', repository),
      'comment',
    ],
    [
      'no Build round for a comment on a pull request',
      [comment(1, 'thanks')],
      item('build-round', repository),
      undefined,
    ],
    [
      'record after a merge',
      [{ kind: 'base-moved', sha: 'b2' }],
      item('record', repository),
      'base-merged',
    ],
    [
      'feature promotion after a merge',
      [{ kind: 'base-moved', sha: 'b2' }],
      item('promote', repository),
      'base-merged',
    ],
    [
      'Build implementation after a merge',
      [{ kind: 'base-moved', sha: 'b2' }],
      item('build-implement', repository),
      'base-merged',
    ],
    [
      'the train’s next head after a merge',
      [{ kind: 'base-moved', sha: 'b2' }],
      item('merge', pull(5)),
      'base-merged',
    ],
    [
      'nothing else after a merge',
      [{ kind: 'base-moved', sha: 'b2' }],
      item('merge', pull(2)),
      undefined,
    ],
    [
      'no repository item without a cause',
      [{ kind: 'checks-completed', number: 2 }],
      item('improve', repository),
      undefined,
    ],
  ])('queues %s', (_name, triggers, given, trigger) => {
    expect(triggerOf(given, scopeOf(triggers, pulls, history))).toBe(trigger);
  });
});

describe('commandTimes', () => {
  it('times each `/tolva` command by subject: its pull request, or the decisions', () => {
    expect(
      commandTimes(
        [comment(1, '/tolva accept'), comment(9, '/tolva wait'), comment(2, 'hi')],
        pulls,
      ),
    ).toEqual([
      ['pull/1', '2026-11-30T10:00:00Z'],
      ['repository', '2026-11-30T10:00:00Z'],
    ]);
  });
});
