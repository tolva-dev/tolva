import { connect as connectPlain, type Socket } from 'node:net';
import { connect as connectTls, type TLSSocket } from 'node:tls';
import type { Duplex } from 'node:stream';
import type { SmtpTransport } from './smtp.ts';

const connectTimeoutMs = 15_000;

/** Real sockets: TLS 1.2 or later with the server's certificate verified for its host name. */
export const netTransport: SmtpTransport = {
  connect: ({ host, port, tls }) =>
    tls
      ? opened(connectTls({ host, port, servername: host, minVersion: 'TLSv1.2' }), 'secureConnect')
      : opened(connectPlain({ host, port }), 'connect'),
  upgrade: (socket, host) =>
    opened(connectTls({ socket, servername: host, minVersion: 'TLSv1.2' }), 'secureConnect'),
};

function opened(socket: Socket | TLSSocket, ready: string): Promise<Duplex> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => socket.destroy(new Error('timed out')), connectTimeoutMs);
    socket.once(ready, () => (clearTimeout(timer), resolve(socket)));
    socket.once('error', (error) => (clearTimeout(timer), reject(error)));
  });
}
