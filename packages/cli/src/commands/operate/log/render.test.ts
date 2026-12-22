import { describe, expect, it } from 'vitest';
import type { RunEvent } from '@tolva/core';
import { commandRun } from '@tolva/runtime/history/run-log.fixtures.ts';
import { renderEvent } from './render.ts';

const base = commandRun({ at: '2026-11-21T00:00:00.000Z', repo: 'o/r', command: '', code: 0 });

function detail(kind: string, payload: unknown): string {
  const line = renderEvent({ ...base, kind, payload } as RunEvent);
  return line.slice(line.indexOf('o/r') + 24);
}

const report = { task: { kind: 'fix-signals' }, status: 'done', run: { agent: 'a' } };
const pruned = { by: 'daemon', stores: [{ store: 'tools', removed: 2 }] };

const cases: Array<[string, unknown, string]> = [
  ['command/run', { command: 'stage:land', code: 1 }, 'stage:land exited 1'],
  ['signal/snapshot', { digest: 'd', counts: { a: 1, b: 2 } }, 'd 3 signals'],
  ['signal/snapshot', { digest: 'd', counts: {}, signals: [] }, 'd 0 signals with the set'],
  ['indicator/value', { indicator: 'i', value: 1, status: 'ok' }, 'i 1 ok'],
  [
    'indicator/value',
    { indicator: 'i', value: 1, status: 'dip', baseStatus: 'ok' },
    'i 1 dip (base ok)',
  ],
  ['decision/asked', { topic: 't', about: 'a', where: 'w' }, 't on a asked in w'],
  ['verdict', { status: 's', verdict: 'pass' }, 's pass'],
  ['finding', { finding: { effect: 'block', kind: 'k', fingerprint: 'f' } }, 'block k f'],
  ['decision/answered', { verb: 'accept', author: 'me', valid: true }, 'accept by @me'],
  [
    'decision/answered',
    { verb: 'accept', author: 'me', valid: false },
    'accept by @me ignored: unknown',
  ],
  [
    'decision/resolved',
    { topic: 't', state: 'closed', chosen: ['a', 'b'], by: 'me' },
    't closed a,b by me',
  ],
  [
    'agent/task',
    { stage: 'improve', task: { kind: 'k', id: '1' }, outcome: 'done', checks: 'pass' },
    'improve k 1 done checks pass',
  ],
  [
    'agent/report',
    { stage: 'improve', agent: 'a', outcome: 'done', reports: [report], checks: 'pass' },
    'improve a done fix-signals done checks pass',
  ],
  [
    'agent/report',
    { stage: 'improve', agent: 'a', outcome: 'done', usage: { costUsd: 1.234 } },
    'improve a done $1.23',
  ],
  [
    'agent/report',
    {
      ...{ stage: 'improve', agent: 'a', outcome: 'done', usage: { costUsd: 1.234 } },
      billing: { mode: 'subscription' },
    },
    'improve a done (subscription)',
  ],
  [
    'write',
    { kind: 'comment', outcome: 'failed', as: 'person', reason: 'r' },
    'comment failed as person: r',
  ],
  ['write', { kind: 'comment', outcome: 'applied' }, 'comment applied'],
  ['work/limited', { kind: 'review', reason: 'r', until: 'u' }, 'review limited: r until u'],
  ['work/limited', { kind: 'review', reason: 'r' }, 'review limited: r'],
  [
    'work/stuck',
    { kind: 'review', startedAt: 's', deadlineAt: 'd' },
    'review stuck: started s, past its deadline d',
  ],
  [
    'work/classified',
    { workType: 'fix', source: 'agent', reason: 'r', recipe: 'x' },
    'fix by agent (r), recipe x',
  ],
  ['rank/result', { use: 'improve', order: ['a', 'b'] }, 'improve ranked a > b'],
  [
    'improve/declined',
    { rule: 'r', outcome: 'declined', fingerprints: ['f'], reason: 'no' },
    'r declined (1 signals): no',
  ],
  [
    'pull/outcome',
    { outcome: 'reverted', origin: 'improve', rule: 'r', by: { pull: 3 } },
    'reverted improve r by #3',
  ],
  [
    'pull/outcome',
    { outcome: 'reverted', origin: 'people', by: { commit: 'abcdef123' } },
    'reverted people by abcdef1',
  ],
  ['pull/outcome', { outcome: 'merged', origin: 'people' }, 'merged people'],
  [
    'notification',
    { reason: 'r', channel: 'c', outcome: 'failed', digest: true, error: 'e' },
    'r failed to c in a digest: e',
  ],
  [
    'claim/result',
    { feature: 'f', claim: 'c', side: 'head', result: 'fail', reason: 'r' },
    'f "c" fail on the head: r',
  ],
  ['smoke/result', { name: 'n', side: 'base', result: 'pass' }, 'n pass on the base'],
  [
    'differential/result',
    { name: 'n', input: 'i', result: 'differs', reason: 'r' },
    'n on i differs: r',
  ],
  [
    'attempt/result',
    {
      ...{ stage: 's', step: 'p', strategy: 'best', attempts: [1, 2], chosen: 1 },
      skipped: { attempts: 1, reason: 'budget' },
    },
    's p best 2 attempts kept 1, 1 skipped: budget',
  ],
  ['recipe/result', { stage: 's', recipe: 'r', steps: [{ step: 'a', status: 'ok' }] }, 's r: a ok'],
  [
    'tradeoff/result',
    {
      ...{ net: 1, class: 'better', offsets: [{ applied: true }] },
      ...{ requirements: [{ met: false }], decision: {}, intent: { justified: 'yes' } },
    },
    'net 1 better, 1 offsets applied, 1 requirements unmet, asked, intent yes',
  ],
  [
    'release/candidate',
    { version: '1.0.0', bump: 'major', pulls: [1] },
    'candidate 1.0.0 (major), 1 pull requests',
  ],
  ['release/verified', { version: '1.0.0', pack: [] }, 'verified 1.0.0: no package smoke'],
  ['release/published', { tag: 'v1', commit: 'abcdef123' }, 'released v1 at abcdef1'],
  ['storage/pruned', pruned, 'daemon removed 2 from tools'],
  ['daemon/exit', { reason: 'signal', pid: 4, signal: 'SIGTERM' }, 'daemon 4 SIGTERM'],
  ['daemon/exit', { reason: 'error', pid: 4, message: 'boom' }, 'daemon 4 error: boom'],
  [
    'daemon/exit',
    { reason: 'update', pid: 4, update: { from: '1.0.0', to: '1.1.0', outcome: 'applied' } },
    'daemon 4 update 1.0.0 -> 1.1.0 applied',
  ],
  ['plugin/unknown', {}, ''],
];

describe('renderEvent', () => {
  it.each(cases)('renders %s', (kind, payload, expected) => {
    expect(detail(kind, payload)).toBe(expected);
  });

  it('names the subject beside the repository for a pull request', () => {
    const event = commandRun({ at: 'a', repo: 'o/r', pull: 2, command: 'c', code: 0 });
    expect(renderEvent(event)).toContain('o/r pull/2');
  });
});
