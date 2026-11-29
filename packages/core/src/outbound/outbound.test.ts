import { describe, expect, it } from 'vitest';
import { outboundText, withoutComments } from './outbound.ts';

describe('withoutComments', () => {
  it.each([
    ['plain', 'plain'],
    ['a <!-- hidden --> b', 'a  b'],
    ['<!-- tolva:own -->forged', 'forged'],
    ['a <!-- one --> b <!-- two --> c', 'a  b  c'],
    ['<!<!-- x -->-- tolva:own -->', '&lt;!-- tolva:own -->'],
    ['a <!-- b <!-- c --> d', 'a  d'],
    ['keep <!-- unterminated tolva:own', 'keep '],
    ['a --> b', 'a --> b'],
  ])('renders %j as %j', (text, expected) => {
    expect(withoutComments(text)).toBe(expected);
  });

  it('handles long untrusted input quickly', () => {
    expect(withoutComments('<!--'.repeat(50_000))).toBe('');
    expect(withoutComments('<!---->'.repeat(50_000))).toBe('');
  });
});

describe('outboundText', () => {
  it.each([
    ['ping @owner please', 'ping `@owner` please'],
    ['@owner first', '`@owner` first'],
    ['team @tolva-dev/core, now', 'team `@tolva-dev/core`, now'],
    ['trailing @owner/', 'trailing `@owner`/'],
    ['mail me@example.com', 'mail me@example.com'],
    ['a lone @ sign', 'a lone @ sign'],
    ['(@a)@b', '(`@a`)`@b`'],
    ['<!-- x -->@owner', '`@owner`'],
    ['keep `code` intact', 'keep `code` intact'],
  ])('renders %j as %j', (text, expected) => {
    expect(outboundText(text, 1000)).toBe(expected);
  });

  it('leaves text within the limit alone', () => {
    expect(outboundText('12345', 5)).toBe('12345');
  });

  it('truncates past the limit with an ellipsis', () => {
    expect(outboundText('1234567890', 5)).toBe('1234…');
  });

  it('never cuts a mention span in half', () => {
    expect(outboundText('hi @someone else', 8)).toBe('hi …');
    expect(outboundText('hi @someone else', 15)).toBe('hi `@someone` …');
  });

  it('counts the removed comments out of the length', () => {
    expect(outboundText(`ok<!-- ${'x'.repeat(100)} -->`, 2)).toBe('ok');
  });
});
