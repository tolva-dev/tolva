import type { Notification, NotificationItem } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { bodyOf, encodedWord, messageOf } from './message.ts';
import { dotStuffed } from './smtp.ts';

const item = (n: number): NotificationItem => ({
  ...{ key: `k${n}`, reason: 'decision', repo: 'o/r', subject: `pull/${n}` },
  ...{ text: 'Accept it?', where: `pull/${n}`, at: '2026-11-30T09:00:00.000Z' },
});

const digest = (count: number): Notification => ({
  title: `tolva: ${count} things need you`,
  digest: true,
  items: Array.from({ length: count }, (_, index) => item(index + 1)),
});

const headers = {
  ...{ from: 'tolva@example.com', to: ['a@example.com', 'b@example.com'] },
  ...{ date: new Date('2026-11-30T09:00:00.000Z'), id: 'abc' },
};

describe('messageOf', () => {
  it('writes the headers and a base64 UTF-8 body', () => {
    const [head = '', body = ''] = messageOf(digest(2), headers).split('\r\n\r\n');
    expect(head.split('\r\n')).toEqual([
      ...['From: tolva@example.com', 'To: a@example.com, b@example.com'],
      ...['Subject: tolva: 2 things need you', 'Date: Mon, 30 Nov 2026 09:00:00 +0000'],
      ...[
        'Message-ID: <abc@tolva>',
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=utf-8',
      ],
      'Content-Transfer-Encoding: base64',
    ]);
    expect(body.split('\r\n').every((line) => line.length <= 76)).toBe(true);
    expect(Buffer.from(body.replaceAll('\r\n', ''), 'base64').toString('utf8')).toBe(
      bodyOf(digest(2)),
    );
  });
});

describe('bodyOf', () => {
  it('lists fifty items with where to answer and counts the rest', () => {
    const lines = bodyOf(digest(52)).split('\n');
    expect(lines[2]).toBe('- o/r pull/1: Accept it? (answer on pull/1)');
    expect(lines).toContain('…and 2 more');
    expect(lines).not.toContain('- o/r pull/51: Accept it? (answer on pull/51)');
  });
});

describe('encodedWord', () => {
  it.each([
    ['plain ASCII', 'o/r pull/7 needs a decision', 'o/r pull/7 needs a decision'],
    ['a line break', 'a\r\nBcc: x@y.z', 'a Bcc: x@y.z'],
    ['non-ASCII', 'déjà', `=?UTF-8?B?${Buffer.from('déjà').toString('base64')}?=`],
  ])('keeps %s safe in a header', (_name, text, expected) => {
    expect(encodedWord(text)).toBe(expected);
  });
});

describe('dotStuffed', () => {
  it.each([
    ['.start', '..start'],
    ['a\r\n.b\r\n..c', 'a\r\n..b\r\n...c'],
    ['a.b', 'a.b'],
  ])('stuffs %j', (data, expected) => {
    expect(dotStuffed(data)).toBe(expected);
  });
});
