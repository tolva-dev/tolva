import type { RunEvent } from '@tolva/core';

/** Markup a forge comment or a run's output could carry; pages must show it as text. */
export const hostile = '<script>alert(1)</script>"\'&';

/** An event on pull request 7 of `o/r` at `head`, in run `run`. */
export function pullEvent(kind: string, payload: unknown, run = 'r1', head = 'h1'): RunEvent {
  return {
    id: `${kind}-${run}`,
    run,
    at: '2026-12-01T10:00:00.000Z',
    repo: 'o/r',
    subject: { kind: 'pull', number: 7 },
    version: head,
    kind,
    v: 1,
    payload,
  } as RunEvent;
}

export function finding(effect: string, message: string, extra: object = {}) {
  return {
    status: 'tolva/verify',
    finding: {
      ...{ check: 'lint', kind: 'lint/new', severity: 'high', subject: 'src/a.ts', message },
      ...{ fingerprint: `fp-${message}`, effect, ...extra },
    },
  };
}

/** A verified head with a blocking and an informing finding, a trade-off, a recipe, and a claim. */
export const pullEvents: RunEvent[] = [
  pullEvent('verdict', {
    status: 'tolva/verify',
    verdict: 'fail',
    findings: { block: ['fp-b'], inform: ['fp-i'] },
  }),
  pullEvent('finding', finding('block', hostile, { evidence: { url: 'javascript:alert(1)' } })),
  pullEvent('finding', finding('inform', 'style', { evidence: { path: 'a.ts', line: 3 } })),
  pullEvent('finding', finding('block', 'stale head'), 'r0', 'h0'),
  pullEvent('tradeoff/result', {
    ...{ status: 'tolva/verify', net: -0.25, class: 'worse', band: 0.1, change: [], lowered: [] },
    deltas: [
      ...[{ id: 'coverage/line', aspect: 'maintainability', unit: '%', base: 80, head: 78 }],
    ].map((delta) => ({ ...delta, delta: -2, scale: 1, weight: 'normal', score: -0.25 })),
    offsets: [{ rule: 1, finding: ['fp-b'], applied: false, reason: hostile }],
  }),
  pullEvent('recipe/result', {
    ...{ stage: 'improve', recipe: 'fix-signal', calls: 'pull/7', attempts: [] },
    steps: [
      {
        step: 'reproduce',
        status: 'passed',
        evidence: [{ kind: 'test', detail: 'red', paths: [] }],
      },
    ],
  }),
  pullEvent('claim/result', {
    ...{ feature: 'cancel', claim: 'Cancels.', side: 'head', result: 'fail' },
    recordings: ['o/r/pull-7/h1/claim-cancel-ab/head'],
  }),
];

/** Markup with the line breaks and indentation of formatted templates taken out, for matching. */
export function squashed(markup: string): string {
  return markup
    .replace(/\s*\n\s*/g, ' ')
    .replace(/ >/g, '>')
    .replace(/> </g, '><')
    .replace(/> /g, '>')
    .replace(/ </g, '<');
}
