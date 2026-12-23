import { describe, expect, it } from 'vitest';
import type { RunEvent } from '@tolva/core';
import { byReason, waitingPulls } from './waiting.ts';

const now = new Date('2026-12-24T00:00:00Z');
const head = 'a'.repeat(40);

function run(command: string, result: object, at = '2026-12-23T00:00:00Z', number = 7): RunEvent {
  return {
    ...{ id: `${command}${at}${number}`, run: 'r', at, v: 1, repo: 'o/r', version: null },
    subject: { kind: 'pull', number },
    kind: 'command/run',
    payload: {
      command,
      args: [String(number)],
      code: 3,
      envelope: { result: { head, ...result } },
    },
  } as RunEvent;
}

const land = (state: string, extra: object = {}, at?: string) =>
  run('stage:land', { step: { state, reason: `${state} reason` }, ...extra }, at);

describe('waitingPulls', () => {
  it.each([
    ['a Land step waiting for a decision', [land('deciding')], 'decision'],
    [
      'a review asking for a decision',
      [run('stage:review', { verdict: 'needs-decision', reason: 'asked' })],
      'decision',
    ],
    ['the needs-human label', [land('blocked', { labels: ['tolva:needs-human'] })], 'needs-human'],
    [
      'a conflict Revise gave up on',
      [run('stage:revise', { repair: 'conflict', reason: 'conflicts need a person' })],
      'conflict',
    ],
    [
      'a conflict on a tolva pull request no Revise ran on',
      [land('conflict', { origin: 'learn' })],
      'conflict',
    ],
    ['a Land step no land rule allows', [land('manual')], 'manual'],
    ['a head unchanged for days', [land('unverified', {}, '2026-12-19T00:00:00Z')], 'stale'],
  ])('lists %s', (_, events, reason) => {
    expect(waitingPulls(events, now).map((pull) => pull.reason)).toEqual([reason]);
  });

  it.each([
    ['a merging pull request', [land('merging')]],
    [
      'a person’s conflict, which Land escalates with the label',
      [land('conflict', { origin: 'human' })],
    ],
    ['a draft, however old', [land('draft', {}, '2026-11-01T00:00:00Z')]],
    [
      'a settled pull request',
      [land('manual'), { ...land('manual'), kind: 'pull/outcome', payload: {} } as RunEvent],
    ],
    [
      'a decision asked on an older head',
      [run('stage:review', { verdict: 'needs-decision', head: 'b'.repeat(40) }), land('merging')],
    ],
  ])('leaves out %s', (_, events) => {
    expect(waitingPulls(events as RunEvent[], now)).toEqual([]);
  });

  it('takes the first reason that applies, says what to do, and how long it has waited', () => {
    const events = [
      land('deciding', { labels: ['tolva:needs-human'] }),
      land('manual', {}, '2026-12-20T00:00:00Z'),
    ];
    expect(waitingPulls(events, now)).toEqual([
      {
        repo: 'o/r',
        number: 7,
        reason: 'decision',
        detail: 'deciding reason',
        action: 'answer it on the Decisions page, or with tolva stage:decide 7 <verb>',
        head,
        since: '2026-12-20T00:00:00Z',
      },
    ]);
  });

  it('groups by reason in a fixed order', () => {
    const events = [
      run('stage:land', { step: { state: 'manual', reason: 'm' } }, '2026-12-23T00:00:00Z', 2),
      run('stage:land', { step: { state: 'deciding', reason: 'd' } }, '2026-12-23T00:00:00Z', 3),
    ];
    expect(
      byReason(waitingPulls(events, now)).map(([reason, pulls]) => [
        reason,
        pulls.map((p) => p.number),
      ]),
    ).toEqual([
      ['decision', [3]],
      ['manual', [2]],
    ]);
  });
});
