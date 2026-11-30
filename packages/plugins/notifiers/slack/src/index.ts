import {
  channelSetting,
  definePlugin,
  postJson,
  type Notification,
  type Notifier,
  type NotifierContext,
} from '@tolva/plugin';
import { slackMessage } from './message.ts';

/** A Slack incoming webhook: `url` is the webhook's URL, which is its secret. */
export const slack: Notifier = { id: 'slack', send: sendSlack };

export const plugin = definePlugin({
  name: '@tolva/plugin-notifiers-slack',
  notifiers: [slack],
});
export default plugin;

async function sendSlack(notification: Notification, { config, fetch }: NotifierContext) {
  const url = channelSetting('slack', config, 'url');
  await postJson('slack', { url, body: JSON.stringify(slackMessage(notification)) }, fetch);
}
