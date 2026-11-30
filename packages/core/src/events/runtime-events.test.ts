import { describe, expect, it } from 'vitest';
import type { ClaimCheck } from '../judgment/runtime-findings.ts';
import { parseRunEvent } from './run-event.ts';
import { runtimeResultEvents, type RuntimeResults } from './runtime-events.ts';

const scope = { repo: 'o/r', subject: { kind: 'pull' as const, number: 3 }, version: 'h1' };
const pass = { status: 'pass' as const };
const fail = (reason: string) => ({ status: 'fail' as const, reason });

const check = (claim: string, head: ClaimCheck['head'], base?: ClaimCheck['base']): ClaimCheck => ({
  feature: 'cancel',
  status: base ? 'goal' : 'invariant',
  claim,
  run: 'true',
  path: '.tolva/features/cancel.cases.yml',
  head,
  ...(base && { base }),
});

const payloads = (results: RuntimeResults) =>
  runtimeResultEvents(scope, results).map((event) => [event.kind, event.payload]);

describe('runtimeResultEvents', () => {
  it.each([
    {
      name: 'one claim per side, failing when any of its cases failed',
      results: { claims: [check('a', pass), check('a', fail('exited with 1'))], smoke: [] },
      expected: [
        [
          'claim/result',
          { feature: 'cancel', claim: 'a', side: 'head', result: 'fail', reason: 'exited with 1' },
        ],
      ],
    },
    {
      name: 'the base side when the case ran there',
      results: { claims: [check('b', pass, fail('no'))], smoke: [] },
      expected: [
        ['claim/result', { feature: 'cancel', claim: 'b', side: 'head', result: 'pass' }],
        [
          'claim/result',
          { feature: 'cancel', claim: 'b', side: 'base', result: 'fail', reason: 'no' },
        ],
      ],
    },
    {
      name: 'smoke checks',
      results: { claims: [], smoke: [{ name: 'help', run: 'x --help', head: pass }] },
      expected: [['smoke/result', { name: 'help', side: 'head', result: 'pass' }]],
    },
    {
      name: 'errors for what a failed setup kept from running',
      results: {
        claims: [],
        smoke: [],
        errored: {
          side: 'head' as const,
          reason: 'setup exited with 1',
          claims: [{ feature: 'cancel', claim: 'a' }],
          smoke: ['help'],
        },
      },
      expected: [
        [
          'claim/result',
          {
            feature: 'cancel',
            claim: 'a',
            side: 'head',
            result: 'error',
            reason: 'setup exited with 1',
          },
        ],
        [
          'smoke/result',
          { name: 'help', side: 'head', result: 'error', reason: 'setup exited with 1' },
        ],
      ],
    },
  ])('records $name', ({ results, expected }) => {
    expect(payloads(results)).toEqual(expected);
  });

  it('gives events the run log accepts', () => {
    const [event] = runtimeResultEvents(scope, { claims: [check('a', pass)], smoke: [] });
    const stamped = { ...event, id: 'e', run: 'r', at: '2026-01-01T00:00:00Z', v: 1 };
    expect(parseRunEvent(stamped)).toMatchObject({ kind: 'claim/result', version: 'h1' });
  });
});
