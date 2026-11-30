import { createHmac } from 'node:crypto';
import {
  channelSetting,
  definePlugin,
  postJson,
  type Notification,
  type Notifier,
  type NotifierContext,
} from '@tolva/plugin';

/** The `schema` of the JSON body, for receivers to check. */
export const webhookSchema = 'tolva.notification/v1';

/**
 * A generic webhook: POSTs the notification as JSON to `url`; with `secret`, signs the body with
 * HMAC-SHA256 in `X-Tolva-Signature: sha256=<hex>`.
 */
export const webhook: Notifier = { id: 'webhook', send: sendWebhook };

export const plugin = definePlugin({
  name: '@tolva/plugin-notifiers-webhook',
  notifiers: [webhook],
});
export default plugin;

async function sendWebhook(notification: Notification, { config, fetch }: NotifierContext) {
  const url = channelSetting('webhook', config, 'url');
  const body = JSON.stringify({ schema: webhookSchema, ...notification });
  const secret = typeof config.secret === 'string' ? config.secret : undefined;
  await postJson('webhook', { url, body, headers: signatureOf(body, secret) }, fetch);
}

/** The signature header for the body, none without a secret. */
export function signatureOf(body: string, secret: string | undefined): Record<string, string> {
  if (!secret) return {};
  const digest = createHmac('sha256', secret).update(body).digest('hex');
  return { 'x-tolva-signature': `sha256=${digest}` };
}
