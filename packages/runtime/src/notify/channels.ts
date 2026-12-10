import type { Notifier } from '@tolva/core';
import { CliError } from '../cli/errors.ts';
import type { NotificationsConfig } from '../config/notifications.ts';

/** A configured channel: its name, the registered notifier, and the notifier's own settings. */
export interface Channel {
  name: string;
  notifier: Notifier;
  config: Readonly<Record<string, unknown>>;
  /** The notifier's least time between two messages for these settings, in milliseconds. */
  interval?: number | undefined;
}

/** The owner's channels, each bound to a registered notifier; an unknown id or a repeated name throws. */
export function channelsOf(config: NotificationsConfig, notifiers: readonly Notifier[]): Channel[] {
  const channels = (config?.channels ?? []).map(({ notifier: id, name, ...settings }) => {
    const notifier = notifiers.find((entry) => entry.id === id);
    if (!notifier) throw new CliError(`no notifier ${id}; use ${idsOf(notifiers)}`);
    return {
      name: name ?? id,
      notifier,
      config: settings,
      interval: intervalOf(notifier, settings),
    };
  });
  const names = channels.map((channel) => channel.name);
  const repeated = names.find((name, index) => names.indexOf(name) !== index);
  if (repeated)
    throw new CliError(`two notification channels are named ${repeated}; give each a name`);
  return channels;
}

function intervalOf(notifier: Notifier, settings: Channel['config']): number | undefined {
  try {
    return notifier.interval?.(settings);
  } catch (error) {
    throw new CliError(error instanceof Error ? error.message : String(error));
  }
}

function idsOf(notifiers: readonly Notifier[]): string {
  return notifiers.map((notifier) => notifier.id).join(', ') || 'a plugin that adds one';
}
