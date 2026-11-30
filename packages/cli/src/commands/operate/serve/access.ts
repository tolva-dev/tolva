import { randomBytes, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { OwnerConfig } from '../../../runtime/config/config.ts';

/** Who may act through the server: the token actions carry, and whether the page embeds it. */
export interface Access {
  host: string;
  loopback: boolean;
  /** The token an action sends in `tokenHeader`; none means actions are off. */
  token?: string;
  /** The page carries the token: only on loopback, where the Host check keeps other sites out. */
  embed: boolean;
}

export const tokenHeader = 'x-tolva-token';

/**
 * Actions on loopback take the configured token or a random one; on any other host they are off
 * unless the owner config sets `serve.remoteActions` and a token, which the page then never carries.
 */
export function accessOf(
  host: string,
  config: OwnerConfig['serve'],
  random: () => string = () => randomBytes(32).toString('hex'),
): Access {
  const loopback = isLoopback(host);
  if (loopback) return { host, loopback, token: config?.token ?? random(), embed: true };
  const token = config?.remoteActions ? config.token : undefined;
  return { host, loopback, ...(token !== undefined && { token }), embed: false };
}

/** On loopback, only requests addressed to a loopback name: a rebound DNS name is refused. */
export function hostAllowed(access: Access, request: IncomingMessage, port: number): boolean {
  if (!access.loopback) return true;
  const names = ['127.0.0.1', 'localhost', '[::1]', urlHost(access.host)];
  return names.some((name) => request.headers.host === `${name}:${port}`);
}

/** Why an action is refused, or undefined when it comes from this server's page with the token. */
export function actionRefusal(access: Access, request: IncomingMessage): string | undefined {
  if (access.token === undefined) return 'owner actions are off on this host';
  const { origin, host } = request.headers;
  if (!origin || !host || origin !== `http://${host}`)
    return 'the request comes from another origin';
  const sent = request.headers[tokenHeader];
  return typeof sent === 'string' && sameSecret(sent, access.token)
    ? undefined
    : `missing or wrong ${tokenHeader}`;
}

export function urlHost(host: string): string {
  return host.includes(':') ? `[${host}]` : host;
}

function isLoopback(host: string): boolean {
  return host === 'localhost' || host === '::1' || /^127\.\d+\.\d+\.\d+$/.test(host);
}

function sameSecret(sent: string, token: string): boolean {
  const [a, b] = [Buffer.from(sent), Buffer.from(token)];
  return a.length === b.length && timingSafeEqual(a, b);
}
