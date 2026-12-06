import { workItem, type WorkItem } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { settledItems } from './settled.ts';

const item = (version = 'h1', facts: WorkItem['facts'] = {}) =>
  workItem({
    repo: 'o/r',
    subject: { kind: 'pull', number: 1 },
    kind: 'review',
    version,
    facts,
    source: { trigger: 'sweep' },
  });

function settled(code = 0) {
  let clock = 0;
  const store = settledItems(1000, () => clock);
  store.keep(item(), 'b1', code);
  return { store, tick: (ms: number) => (clock += ms) };
}

describe('settledItems', () => {
  it.each([
    ['the same head and base', item(), 'b1', true],
    ['a new head', item('h2'), 'b1', false],
    ['a moved base', item(), 'b2', false],
    ['an unknown base', item(), undefined, false],
    ['a person waiting', item('h1', { waiting: 'person' }), 'b1', false],
  ])('holds an answered item on %s: %s', (_name, asked, base, held) => {
    expect(settled().store.holds(asked, base)).toBe(held);
  });

  it.each([
    [0, true],
    [1, true],
    [2, false],
    [3, false],
  ])('settles a run that exited %i: %s', (code, held) => {
    expect(settled(code).store.holds(item(), 'b1')).toBe(held);
  });

  it('runs an answer again once it is old, and forgets one a later run did not answer', () => {
    const { store, tick } = settled();
    tick(1000);
    expect(store.holds(item(), 'b1')).toBe(false);
    store.keep(item(), 'b1', 0);
    store.keep(item(), 'b1', 2);
    expect(store.holds(item(), 'b1')).toBe(false);
  });

  it('never settles a repository item', () => {
    const store = settledItems();
    const record = workItem({
      ...{ repo: 'o/r', subject: { kind: 'repository' }, kind: 'record', version: '' },
      ...{ facts: {}, source: { trigger: 'sweep' } },
    });
    store.keep(record, 'b1', 0);
    expect(store.holds(record, 'b1')).toBe(false);
  });
});
