import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { insightsScript } from './insights-script.ts';

interface Node {
  tag: string;
  className?: string;
  title?: string;
  textContent?: string;
  children: (Node | string)[];
  append(...nodes: (Node | string)[]): void;
}

const element = (tag: string): Node => ({
  tag,
  children: [],
  append(...nodes) {
    this.children.push(...nodes);
  },
});

const textOf = (node: Node | string): string =>
  typeof node === 'string' ? node : (node.textContent ?? '') + node.children.map(textOf).join('');

function claimsCell(feature: unknown): Node {
  const cell = (text: string, cls?: string) => ({
    ...element('td'),
    textContent: text,
    className: cls,
  });
  const context = { document: { createElement: element }, cell, feature };
  return runInNewContext(`${insightsScript}\nclaimsCell(feature)`, context) as Node;
}

describe('the features table', () => {
  it('marks each claim with its newest result', () => {
    const td = claimsCell({
      passing: 1,
      claims: [
        { text: 'Cancels.', result: 'pass' },
        { text: 'Refunds.', result: 'fail' },
        { text: 'Emails.', result: 'error' },
        { text: 'Logs.', result: null },
      ],
    });
    expect(td.textContent).toBe('1 of 4 passing');
    expect(td.children.map(textOf)).toEqual(['✓ Cancels.', '✗ Refunds.', '! Emails.', '· Logs.']);
    const marks = td.children.map((line) => (line as Node).children[0] as Node);
    expect(marks.map((mark) => mark.className)).toEqual([
      'claim-pass',
      'claim-fail',
      'claim-error',
      'claim-none',
    ]);
  });
});
