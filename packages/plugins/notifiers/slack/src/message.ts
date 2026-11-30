import type { Notification, NotificationItem } from '@tolva/plugin';

/** Items listed in one message; the rest are counted, as a section holds at most 3000 characters. */
const maxItems = 20;
const maxSection = 3000;
const maxHeader = 150;

/** An incoming-webhook message: `text` for the notification preview, blocks for the body. */
export function slackMessage(notification: Notification) {
  const { title, items } = notification;
  const listed = items.slice(0, maxItems).map(lineOf);
  const more = items.length > maxItems ? [`…and ${items.length - maxItems} more`] : [];
  return {
    text: title,
    blocks: [
      { type: 'header', text: { type: 'plain_text', text: clip(title, maxHeader) } },
      {
        type: 'section',
        text: { type: 'mrkdwn', text: clip([...listed, ...more].join('\n'), maxSection) },
      },
    ],
  };
}

function lineOf({ repo, subject, text, where }: NotificationItem): string {
  const answer = where ? ` (answer on ${escaped(where)})` : '';
  return `• *${escaped(repo)}* ${escaped(subject)}: ${escaped(text)}${answer}`;
}

/** Slack's mrkdwn control characters, escaped as its docs ask. */
function escaped(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`;
}
