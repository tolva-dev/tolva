import { describe, expect, it } from 'vitest';
import { needsObservation, revisionOf, unguarded, writeStaleness } from './stale.ts';
import { writeOf } from './writes.fixtures.ts';

const label = (expected = {}) => writeOf('label', { add: ['x'], remove: [] }, { expected });

describe('writeStaleness', () => {
  it.each([
    ['the same head', { head: 'h1' }, { head: 'h1' }, undefined],
    ['a moved head', { head: 'h1' }, { head: 'h2' }, 'head moved to h2'],
    ['a moved base', { base: 'b1' }, { base: 'b2' }, 'base moved to b2'],
    ['changed labels', { labels: ['a'] }, { labels: ['b'] }, 'labels changed'],
    [
      'an edited body',
      { revision: revisionOf('a') },
      { revision: revisionOf('b') },
      'the body was edited',
    ],
    ['the same body', { revision: revisionOf('a') }, { revision: revisionOf('a') }, undefined],
    ['a lease, left to the push', { ref: 'r1' }, {}, undefined],
  ])('compares %s', (_, expected, observed, reason) => {
    expect(writeStaleness(label(expected), observed)).toBe(reason);
  });
});

describe('unguarded', () => {
  it.each([
    ['a label without expected facts', label(), true],
    ['a label expecting a head', label({ head: 'h1' }), false],
    [
      'a comment without expected facts',
      writeOf('comment', { body: 'b' }, { expected: {} }),
      false,
    ],
  ])('%s', (_, write, result) => {
    expect(unguarded(write)).toBe(result);
  });
});

describe('needsObservation', () => {
  it.each([
    ['a head', { head: 'h1' }, true],
    ['only a lease', { ref: 'r1' }, false],
    ['nothing', {}, false],
  ])('re-reads for %s', (_, expected, result) => {
    expect(needsObservation(label(expected))).toBe(result);
  });
});
