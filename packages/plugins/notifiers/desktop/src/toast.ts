import type { Notification, NotificationItem } from '@tolva/plugin';
import type { Toast } from './commands.ts';

/** Items a toast lists; the rest are counted, as a toast shows a few lines at most. */
const maxItems = 3;
const maxTitle = 100;
const maxBody = 300;

/** The notification as a toast: its title, and a line per item up to three. */
export function toastOf({ title, items }: Notification): Toast {
  const listed = items.slice(0, maxItems).map(lineOf);
  const more = items.length > maxItems ? [`…and ${items.length - maxItems} more`] : [];
  return {
    title: clip(plain(title), maxTitle),
    body: clip([...listed, ...more].join('\n'), maxBody),
  };
}

function lineOf({ repo, subject, text }: NotificationItem): string {
  return plain(`${repo} ${subject}: ${text}`);
}

/** Control characters and markup brackets dropped, as notify-send reads its body as markup. */
function plain(text: string): string {
  return text.replace(/[\p{Cc}<>&]/gu, ' ');
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
