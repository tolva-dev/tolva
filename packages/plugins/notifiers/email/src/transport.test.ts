import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { describe, expect, it, onTestFinished } from 'vitest';
import { netTransport } from './transport.ts';

/** A local server that greets plain clients and hangs up, as no TLS server would. */
async function plainServer(): Promise<number> {
  const sockets = new Set<Socket>();
  const server: Server = createServer((socket) => {
    sockets.add(socket);
    socket.end('220 ready\r\n');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  onTestFinished(
    () =>
      new Promise<void>((resolve) => {
        sockets.forEach((socket) => socket.destroy());
        server.close(() => resolve());
      }),
  );
  return (server.address() as AddressInfo).port;
}

/** A port nothing listens on: one a server held and released. */
async function closedPort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  await new Promise((resolve) => server.close(resolve));
  return port;
}

describe('netTransport', () => {
  it('opens a plain connection', async () => {
    const socket = await netTransport.connect({
      host: '127.0.0.1',
      port: await plainServer(),
      tls: false,
    });
    expect(socket.readable).toBe(true);
    socket.destroy();
  });

  it('rejects when nothing listens', async () => {
    const target = { host: '127.0.0.1', port: await closedPort(), tls: false };
    await expect(netTransport.connect(target)).rejects.toThrow(/ECONNREFUSED/);
  });

  it('rejects a TLS connection to a server that does not speak TLS', async () => {
    const target = { host: 'localhost', port: await plainServer(), tls: true };
    await expect(netTransport.connect(target)).rejects.toThrow();
  });

  it('rejects an upgrade the server hangs up on', async () => {
    const port = await plainServer();
    const socket = await netTransport.connect({ host: '127.0.0.1', port, tls: false });
    await expect(netTransport.upgrade(socket, 'localhost')).rejects.toThrow();
    socket.destroy();
  });

  it('rejects, rather than throws, a TLS connection to an IP address', async () => {
    const target = { host: '127.0.0.1', port: await plainServer(), tls: true };
    await expect(netTransport.connect(target)).rejects.toThrow();
  });
});
