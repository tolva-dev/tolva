import { describe, expect, it } from 'vitest';
import { html } from './html.ts';
import { numericColumns } from './numeric.ts';

describe('numericColumns', () => {
  it.each([
    { name: 'counts', rows: [[1], [22]], numeric: [true] },
    {
      name: 'amounts and shares',
      rows: [['$3.40'], ['27%'], ['1.2M'], ['850 ms']],
      numeric: [true],
    },
    { name: 'signed scores', rows: [['-0.33'], ['+0.41']], numeric: [true] },
    { name: 'placeholders aside', rows: [['-'], ['4']], numeric: [true] },
    { name: 'only placeholders', rows: [['-'], ['-']], numeric: [false] },
    { name: 'words', rows: [['improve'], ['3']], numeric: [false] },
    { name: 'markup around a number', rows: [[html`<strong>12</strong>`]], numeric: [false] },
    { name: 'escaped text of a number', rows: [[html`${12}`]], numeric: [true] },
    { name: 'times', rows: [[html`<time>2026-12-06 12:00</time>`]], numeric: [false] },
    {
      name: 'mixed columns',
      rows: [
        ['a', 1],
        ['b', 2],
      ],
      numeric: [false, true],
    },
  ])('$name', ({ rows, numeric }) => {
    expect(numericColumns(rows)).toEqual(numeric);
  });
});
