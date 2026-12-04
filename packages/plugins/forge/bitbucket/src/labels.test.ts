import { describe, expect, it } from 'vitest';
import { labelsOf, withLabels, withoutLabels } from './labels.ts';

const carrying = 'Body\n\n[//]: # (tolva-labels: tolva:idea, tolva:hold)';

describe('labels in descriptions', () => {
  it.each([
    [carrying, ['tolva:idea', 'tolva:hold']],
    ['Body', []],
    [null, []],
    ['[//]: # (tolva-labels: )', []],
  ])('reads the labels of %j', (text, labels) => {
    expect(labelsOf(text)).toEqual(labels);
  });

  it('strips the labels line from what people read', () => {
    expect(withoutLabels(carrying)).toBe('Body');
    expect(withoutLabels(undefined)).toBe('');
  });

  it.each([
    ['Body', ['a', 'b', 'a'], 'Body\n\n[//]: # (tolva-labels: a, b)'],
    [carrying, ['x'], 'Body\n\n[//]: # (tolva-labels: x)'],
    [carrying, [], 'Body'],
  ])('writes %j with %j', (text, labels, expected) => {
    expect(withLabels(text, labels)).toBe(expected);
  });
});
