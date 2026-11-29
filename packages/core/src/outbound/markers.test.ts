import { describe, expect, it } from 'vitest';
import { fingerprintMarker, isOwn, markOwn, ownMarker, readFingerprint } from './markers.ts';
import { steering } from './steering.ts';

describe('own-text marker', () => {
  it('appends the marker once', () => {
    expect(markOwn('hello')).toBe(`hello\n\n${ownMarker}`);
    expect(markOwn(markOwn('hello'))).toBe(`hello\n\n${ownMarker}`);
    expect(markOwn('<!-- tolva:fingerprint a -->')).toBe(
      `<!-- tolva:fingerprint a -->\n\n${ownMarker}`,
    );
  });

  it.each([
    [ownMarker, true],
    ['<!-- tolva:verify -->\nVerified', true],
    ['<!-- tolva:fingerprint abc -->', true],
    ['<!-- a person -->', false],
    ['tolva: please look', false],
  ])('treats %j as own text: %s', (text, expected) => {
    expect(isOwn(text)).toBe(expected);
  });
});

describe('fingerprint marker', () => {
  it('round-trips a value through a body', () => {
    const body = `Summary\n\n${fingerprintMarker('rule/abc:0123.x')}\n${ownMarker}`;
    expect(readFingerprint(body)).toBe('rule/abc:0123.x');
  });

  it.each(['', 'a b', 'a-->', 'a\n', '<x>'])('rejects the value %j', (value) => {
    expect(() => fingerprintMarker(value)).toThrow('Invalid issue fingerprint');
  });

  it.each([
    ['no marker', undefined],
    ['<!-- tolva:fingerprint -->', undefined],
    ['<!-- tolva:fingerprint a b -->', undefined],
    ['<!-- tolva:fingerprint 0123abcd -->', '0123abcd'],
    ['<!-- tolva:fingerprint 0123abcd', '0123abcd'],
  ])('reads %j as %j', (text, expected) => {
    expect(readFingerprint(text)).toBe(expected);
  });
});

describe('steering', () => {
  const comment = (author: string, body = 'yes') => ({ author, body, createdAt: '' });
  const writers = new Set(['owner', 'maintainer']);

  it.each([
    [comment('owner'), true],
    [comment('maintainer', 'go with option B'), true],
    [comment('stranger'), false],
    [comment('', 'ghost'), false],
    [comment('owner', `Decision needed\n\n${ownMarker}`), false],
    [comment('owner', '<!-- tolva:verify -->\n/tolva accept'), false],
  ])('keeps %j: %s', (input, kept) => {
    expect(steering([input], writers)).toEqual(kept ? [input] : []);
  });

  it('keeps the order and any extra fields', () => {
    const comments = [
      { ...comment('owner', 'a'), id: 1 },
      comment('x'),
      { ...comment('maintainer', 'b'), id: 2 },
    ];
    expect(steering(comments, writers).map((kept) => kept.body)).toEqual(['a', 'b']);
  });
});
