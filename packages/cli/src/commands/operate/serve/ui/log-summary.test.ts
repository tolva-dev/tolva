import { describe, expect, it } from 'vitest';
import { summaryOf } from './log-summary.ts';
import { pullEvent } from './pull.fixtures.ts';

describe('summaryOf', () => {
  it.each([
    ['command/run', { command: 'stage:land', code: 3 }, 'stage:land: waiting'],
    ['command/run', { command: 'stage:land', code: 9 }, 'stage:land: 9'],
    ['verdict', { status: 'tolva/verify', verdict: 'pass' }, 'tolva/verify: pass'],
    ['finding', { finding: { effect: 'block', kind: 'k', message: 'm' } }, 'block k: m'],
    ['decision/asked', { topic: 'verdict', question: 'q?' }, 'verdict: q?'],
    ['decision/answered', { author: 'me', verb: 'accept' }, 'me answered accept'],
    ['decision/resolved', { state: 'closed', by: 'me' }, 'closed by me'],
    ['indicator/value', { indicator: 'i', value: 2 }, 'i = 2 (not judged)'],
    ['indicator/value', { indicator: 'i', value: 2, status: 'ok' }, 'i = 2 (ok)'],
    ['work/limited', { kind: 'review', reason: 'quota' }, 'review: quota'],
    ['pull/outcome', { outcome: 'merged' }, 'merged'],
    ['tradeoff/result', { class: 'worse', net: -1 }, 'worse, net -1'],
    ['recipe/result', { recipe: 'r', steps: [{}, {}] }, 'r: 2 steps'],
    ['agent/report', { stage: 'improve', agent: 'a', outcome: 'done' }, 'improve a: done'],
    ['rank/result', { use: 'u', order: [], a: 1, b: 2, c: 3 }, 'use, order, a, b'],
    ['finding', {}, ''],
  ])('summarizes %s', (kind, payload, expected) => {
    expect(summaryOf(pullEvent(kind, payload))).toBe(expected);
  });
});
