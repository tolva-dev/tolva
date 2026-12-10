import { connect as connectPlain, isIP, type Socket } from 'node:net';
import { connect as connectTls, type TLSSocket } from 'node:tls';
import type { Duplex } from 'node:stream';
import type { SmtpTransport } from './smtp.ts';

const connectTimeoutMs = 15_000;

/** Real sockets: TLS 1.2 or later with the server's certificate verified for its host name. */
export const netTransport: SmtpTransport = {
  connect: async ({ host, port, tls }) =>
    tls
      ? opened(connectTls({ ...tlsOptions(host), port }), 'secureConnect')
      : opened(connectPlain({ host, port }), 'connect'),
  upgrade: async (socket, host) =>
    opened(connectTls({ ...tlsOptions(host), socket }), 'secureConnect'),
};

/** The certificate is checked against `host`; SNI is only sent for a name, never an IP address. */
function tlsOptions(host: string) {
  return { host, ...(isIP(host) === 0 && { servername: host }), minVersion: 'TLSv1.2' as const };
}

function opened(socket: Socket | TLSSocket, ready: string): Promise<Duplex> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => socket.destroy(new Error('timed out')), connectTimeoutMs);
    socket.once(ready, () => (clearTimeout(timer), resolve(socket)));
    socket.once('error', (error) => (clearTimeout(timer), reject(error)));
  });
}
