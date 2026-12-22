/** Why tolva tells the owner: something only a person can answer or unblock, or a daemon that died. */
export const notificationReasons = ['decision', 'escalation', 'budget', 'learn', 'daemon'] as const;

export type NotificationReason = (typeof notificationReasons)[number];

/** One thing that waits for a person, built by tolva from the run log. */
export interface NotificationItem {
  /** Stable per thing and version (a decision id and head, a subject and head); receivers may dedupe by it. */
  key: string;
  reason: NotificationReason;
  /** `owner/name`. */
  repo: string;
  /** As text: `pull/154`, `issue/9`, or `repository`. */
  subject: string;
  /** One line for people: the decision's question, or why tolva stopped. */
  text: string;
  /** Where to answer, when there is one place: `pull/154`, `issue/9`. */
  where?: string;
  /** When tolva recorded it, ISO UTC. */
  at: string;
}

/** What one send carries: a single item, or the day's items in digest mode. */
export interface Notification {
  /** One line summing up the items. */
  title: string;
  digest: boolean;
  items: NotificationItem[];
}

/**
 * What a notifier gets with each send: its channel's section of `notifications.channels` in the
 * owner config, unvalidated, and the fetch to send with. Secrets in `config` must never reach an
 * error message or a log.
 */
export interface NotifierContext {
  config: Readonly<Record<string, unknown>>;
  fetch: typeof fetch;
}

/** A channel that tells the owner: a webhook, a chat service. `send` throws when it failed. */
export interface Notifier {
  id: string;
  send(notification: Notification, context: NotifierContext): Promise<void>;
  /**
   * The least milliseconds between two messages to a channel with these settings, for channels
   * that must not flood (email); items that come meanwhile go out together. Throws on a setting
   * it rejects, so the daemon refuses to start.
   */
  interval?(config: NotifierContext['config']): number | undefined;
}

/** A string setting of a channel, or a throw naming the setting (never its value). */
export function channelSetting(
  notifier: string,
  config: NotifierContext['config'],
  key: string,
): string {
  const value = config[key];
  if (typeof value !== 'string' || value === '')
    throw new Error(`${notifier} channel needs ${key} in notifications.channels`);
  return value;
}

/**
 * Posts JSON with a ten-second timeout; throws on a network error or a non-2xx status with only
 * the status, so the URL and the tokens it may embed stay out of errors.
 */
export async function postJson(
  notifier: string,
  { url, body, headers = {} }: { url: string; body: string; headers?: Record<string, string> },
  send: typeof fetch,
): Promise<void> {
  const init = {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'tolva', ...headers },
    body,
    signal: AbortSignal.timeout(10_000),
  };
  const response = await send(url, init).catch(() => {
    throw new Error(`${notifier} request failed or timed out`);
  });
  if (!response.ok) throw new Error(`${notifier} answered ${response.status}`);
}
