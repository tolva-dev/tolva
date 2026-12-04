import { channelSetting, type NotifierContext } from '@tolva/plugin';

type Config = NotifierContext['config'];

/** What one send needs, read from the channel's settings and the environment it names. */
export interface EmailSettings {
  host: string;
  port: number;
  /** `tls` connects over TLS (port 465); `starttls` upgrades a plain connection (port 587). */
  security: 'tls' | 'starttls';
  from: string;
  to: string[];
  credentials?: { user: string; password: string } | undefined;
}

/** Minutes between two emails to a channel when `intervalMinutes` is not set. */
const defaultIntervalMinutes = 15;

const defaultPorts = { tls: 465, starttls: 587 } as const;

const credentialKeys = ['user', 'username', 'password', 'pass', 'auth'];

const address = /^[^\s<>@,;"]+@[^\s<>@,;"]+$/;

/** The channel's settings, with the credentials read from the environment variables it names. */
export function emailSettings(config: Config, env: NodeJS.ProcessEnv): EmailSettings {
  refuseCredentials(config);
  const security = securityOf(config.security);
  return {
    host: channelSetting('email', config, 'host'),
    port: portOf(config.port, defaultPorts[security]),
    security,
    from: addressOf(channelSetting('email', config, 'from'), 'from'),
    to: recipientsOf(config.to),
    credentials: credentialsOf(config, env),
  };
}

/** The channel's least time between two emails, in milliseconds. */
export function emailInterval(config: Config): number {
  const minutes = config.intervalMinutes ?? defaultIntervalMinutes;
  if (typeof minutes !== 'number' || !Number.isInteger(minutes) || minutes < 1)
    throw new Error('email channel needs intervalMinutes as a whole number of 1 or more');
  return minutes * 60_000;
}

function refuseCredentials(config: Config): void {
  const found = credentialKeys.find((key) => key in config);
  if (found)
    throw new Error(
      `email channel takes credentials from environment variables, never ${found} in the config: set userEnv and passwordEnv`,
    );
}

function securityOf(value: unknown): EmailSettings['security'] {
  if (value === undefined || value === 'starttls' || value === 'tls') return value ?? 'starttls';
  throw new Error('email channel needs security as tls or starttls');
}

function portOf(value: unknown, fallback: number): number {
  if (value === undefined) return fallback;
  if (typeof value === 'number' && Number.isInteger(value) && value > 0 && value < 65_536)
    return value;
  throw new Error('email channel needs port as a TCP port number');
}

function recipientsOf(value: unknown): string[] {
  const list = typeof value === 'string' ? [value] : Array.isArray(value) ? value : [];
  if (list.length === 0) throw new Error('email channel needs to in notifications.channels');
  return list.map((entry) => addressOf(entry, 'to'));
}

function addressOf(value: unknown, key: string): string {
  if (typeof value === 'string' && address.test(value)) return value;
  throw new Error(`email channel needs ${key} as plain addresses like owner@example.com`);
}

function credentialsOf(config: Config, env: NodeJS.ProcessEnv): EmailSettings['credentials'] {
  if (config.userEnv === undefined && config.passwordEnv === undefined) return undefined;
  return { user: fromEnv(config, env, 'userEnv'), password: fromEnv(config, env, 'passwordEnv') };
}

function fromEnv(config: Config, env: NodeJS.ProcessEnv, key: string): string {
  const name = channelSetting('email', config, key);
  const value = env[name];
  if (!value) throw new Error(`email channel's ${key} names ${name}, which is not set`);
  return value;
}
