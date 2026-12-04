import { randomUUID } from 'node:crypto';
import { hostname } from 'node:os';
import {
  definePlugin,
  type Notification,
  type Notifier,
  type NotifierContext,
} from '@tolva/plugin';
import { messageOf } from './message.ts';
import { emailInterval, emailSettings } from './settings.ts';
import { deliver, type SmtpTransport } from './smtp.ts';
import { netTransport } from './transport.ts';

/** What an email send reads from outside the channel's settings; tests pass fakes. */
export interface EmailSources {
  env?: NodeJS.ProcessEnv;
  transport?: SmtpTransport;
  now?: () => Date;
  /** The name tolva greets the server with (EHLO). */
  name?: string;
}

/**
 * Email over SMTP with TLS or STARTTLS: credentials come from the environment variables the
 * channel names (`userEnv`, `passwordEnv`), never from a config file, and the channel sends at
 * most one email per `intervalMinutes`, the items in between going out together.
 */
export function emailNotifier(sources: EmailSources = {}): Notifier {
  return {
    id: 'email',
    interval: emailInterval,
    send: (notification, context) => sendEmail(notification, context, sources),
  };
}

export const email = emailNotifier();

export const plugin = definePlugin({
  name: '@tolva/plugin-notifiers-email',
  notifiers: [email],
});
export default plugin;

async function sendEmail(
  notification: Notification,
  { config }: NotifierContext,
  { env = process.env, transport = netTransport, now = () => new Date(), name }: EmailSources,
): Promise<void> {
  const settings = emailSettings(config, env);
  const headers = { from: settings.from, to: settings.to, date: now(), id: randomUUID() };
  const mail = { from: settings.from, to: settings.to, data: messageOf(notification, headers) };
  await deliver(settings, mail, transport, name ?? hostname());
}
