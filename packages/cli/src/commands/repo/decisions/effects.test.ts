import type { Asker, DecisionWrite } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { Ask } from './asks.ts';
import { effectWrites } from './effects.ts';
import type { Tracked } from './plan.ts';

const tracked: Tracked = {
  issue: { number: 4, url: 'u', title: 't', body: '', labels: ['tolva:decision'], state: 'open' },
  id: 'd',
  mark: { since: 's', asked: 's', version: 'v1' },
};
const askWith = (writes?: readonly DecisionWrite[]): Ask => {
  const asker: Asker = { id: 'train:asker', topic: 'train:release', ask: () => [] };
  return {
    decision: { topic: 'train:release', subject: { kind: 'repository' }, version: 'v1' },
    title: 'Release?',
    question: 'Ship?',
    context: [],
    asker: writes === undefined ? asker : { ...asker, apply: () => writes },
  };
};
const source = { command: 'repo:decisions', action: 'train:asker' };

describe('effectWrites', () => {
  it.each([
    [
      'labels the issue it decided, expecting its labels',
      { kind: 'label', add: ['shipped'], remove: ['waiting'] },
      { add: ['shipped'], remove: ['waiting'] },
    ],
    [
      'labels with nothing to remove',
      { kind: 'label', add: ['shipped'] },
      { add: ['shipped'], remove: [] },
    ],
  ] as const)('%s', (_case, write, payload) => {
    expect(effectWrites(tracked, askWith([write]), { verb: 'ship' })).toEqual([
      {
        as: 'tolva',
        source,
        kind: 'label',
        subject: { kind: 'issue', number: 4 },
        payload,
        expected: { labels: ['tolva:decision'] },
      },
    ]);
  });

  it('writes nothing for an asker with no effect', () => {
    expect(effectWrites(tracked, askWith(), { verb: 'ship' })).toEqual([]);
  });
});
