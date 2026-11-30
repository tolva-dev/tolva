// A notifier: a channel that tells the owner when tolva stops for a person. The channel's settings
// come from `notifications.channels` in the owner config; keep them out of error messages.
import {
  channelSetting,
  definePlugin,
  type Notification,
  type Notifier,
  type NotifierContext,
} from '@tolva/plugin';

function textOf({ title, items }: Notification): string {
  const lines = items.map((item) => `${item.repo} ${item.subject}: ${item.text}`);
  return [title, ...lines].join('\n');
}

async function send(notification: Notification, { config, fetch }: NotifierContext) {
  const url = channelSetting('acme-push', config, 'url');
  const response = await fetch(url, { method: 'POST', body: textOf(notification) });
  if (!response.ok) throw new Error(`acme-push answered ${response.status}`);
}

export const acmePush: Notifier = { id: 'acme-push', send };

export default definePlugin({ name: 'tolva-plugin-acme-push', notifiers: [acmePush] });
