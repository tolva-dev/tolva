import { describe, expect, it } from 'vitest';
import type { RunEvent, TradeoffOutcome } from '@tolva/core';
import { asksIntent, priorIntent } from './ask.ts';
import { intentTask } from './task.ts';

const tradeoff = {
  ...{ net: 0.1, class: 'neutral', band: 0.5, offsets: [], requirements: [], lowered: [] },
  deltas: [
    { id: 'metrics/code-lines', unit: 'lines', base: 100, head: 160, delta: 60, score: -0.6 },
    { id: 'metrics/files', unit: 'files', base: 4, head: 4, delta: 0, score: 0 },
  ],
  change: [],
  decision: { findings: ['budget'] },
} as unknown as TradeoffOutcome;

const settings = (agents: Record<string, { agent: string }> = {}) =>
  ({ workType: 'refactor', agents, attempts: {}, budget: {} }) as const;

describe('asksIntent', () => {
  it.each([
    ['the policy turns it on', { judge: true }, settings(), false, true],
    [
      'the recipe names an agent',
      {},
      settings({ 'judge-tradeoff': { agent: 'codex' } }),
      false,
      true,
    ],
    ['nothing turns it on', {}, settings(), false, false],
    ['it runs in CI', { judge: true }, settings(), true, false],
  ])('asks when %s', (_, policy, recipe, ci, asked) => {
    expect(asksIntent(tradeoff, policy, recipe, ci)).toBe(asked);
  });

  it('asks nothing when the owner is not asked to decide', () => {
    const settled = { ...tradeoff, decision: undefined } as unknown as TradeoffOutcome;
    expect(asksIntent(settled, { judge: true }, undefined, false)).toBe(false);
  });
});

describe('priorIntent', () => {
  it('reuses the intent recorded for the same head only', () => {
    const intent = { justified: 'no', reason: 'r', agent: 'claude' };
    const event = (version: string) =>
      ({ kind: 'tradeoff/result', version, payload: { intent } }) as unknown as RunEvent;
    const read = () => [event('old'), event('h')];
    expect(priorIntent(read, { repo: 'o/r', pull: 5, head: 'h' })).toEqual(intent);
    expect(priorIntent(read, { repo: 'o/r', pull: 5, head: 'other' })).toBeUndefined();
  });
});

describe('intentTask', () => {
  it('attaches the stated intent and the moved indicators as data', () => {
    const task = intentTask(
      {
        pull: { number: 5, title: 'Split the parser', body: 'Why' },
        tradeoff,
        workType: 'refactor',
      },
      { repository: 'o/r', head: 'h', budget: {} },
    );
    expect(task.kind).toBe('judge-tradeoff');
    const [pull, table] = task.context.attachments ?? [];
    expect(pull).toEqual({ name: 'Pull request #5', text: 'Split the parser\n\nWhy' });
    expect(table?.text).toContain('id: metrics/code-lines');
    expect(table?.text).not.toContain('metrics/files');
    expect(table?.text).toContain('workType: refactor');
  });
});
