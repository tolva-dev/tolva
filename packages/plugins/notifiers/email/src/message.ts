import type { Notification, NotificationItem } from '@tolva/plugin';

/** Items listed in one email; the rest are counted. */
const maxItems = 50;

/** The envelope's addresses and what makes each message unique. */
export interface MessageHeaders {
  from: string;
  to: string[];
  date: Date;
  id: string;
}

/** The notification as an RFC 5322 message: plain UTF-8 text, base64 so any server takes it. */
export function messageOf(notification: Notification, headers: MessageHeaders): string {
  const lines = [
    `From: ${headers.from}`,
    `To: ${headers.to.join(', ')}`,
    `Subject: ${encodedWord(notification.title)}`,
    `Date: ${headers.date.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${headers.id}@tolva>`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=utf-8',
    'Content-Transfer-Encoding: base64',
    '',
    ...wrapped(Buffer.from(bodyOf(notification), 'utf8').toString('base64'), 76),
  ];
  return lines.join('\r\n');
}

/** The text: the title, one line per item with where to answer, and how to answer. */
export function bodyOf({ title, items }: Notification): string {
  const listed = items.slice(0, maxItems).map(lineOf);
  const more = items.length > maxItems ? [`…and ${items.length - maxItems} more`] : [];
  const answer =
    'Answer where each item says, or with `tolva decide`; replies to this email are not read.';
  return [title, '', ...listed, ...more, '', answer, ''].join('\n');
}

/** A header value with line breaks removed, as an RFC 2047 word when it is not plain ASCII. */
export function encodedWord(text: string): string {
  const flat = text.replace(/[\r\n]+/g, ' ');
  if (/^[\x20-\x7e]*$/.test(flat)) return flat;
  return `=?UTF-8?B?${Buffer.from(flat, 'utf8').toString('base64')}?=`;
}

function lineOf({ repo, subject, text, where }: NotificationItem): string {
  const answer = where ? ` (answer on ${where})` : '';
  return `- ${repo} ${subject}: ${text}${answer}`;
}

function wrapped(text: string, width: number): string[] {
  return Array.from({ length: Math.ceil(text.length / width) }, (_, index) =>
    text.slice(index * width, (index + 1) * width),
  );
}
