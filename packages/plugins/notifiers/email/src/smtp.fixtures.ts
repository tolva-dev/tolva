import { createServer, connect, type Socket } from 'node:net';
import type { SmtpTransport } from './smtp.ts';

/** Replies by command verb; a test overrides one to make the server refuse it. */
export type Script = Record<string, string>;

const defaults: Script = {
  EHLO: '250-fake.example\r\n250-STARTTLS\r\n250 AUTH LOGIN PLAIN',
  STARTTLS: '220 go ahead',
  AUTH: '235 accepted',
  MAIL: '250 ok',
  RCPT: '250 ok',
  DATA: '354 end with .',
  QUIT: '221 bye',
};

/** A fake SMTP server on a local port that records every command line and the data it got. */
export async function fakeSmtp(script: Script = {}) {
  const replies = { ...defaults, ...script };
  const seen = { commands: [] as string[], data: [] as string[] };
  const server = createServer((socket) => converse(socket, replies, seen));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 0;
  const close = () => new Promise<void>((resolve) => server.close(() => resolve()));
  return { port, ...seen, close };
}

/**
 * Plain sockets to the fake server whatever the security, recording what was asked: the TLS
 * handshake itself is node:tls's, so the fake checks the conversation around it.
 */
export function fakeTransport(port: number) {
  const calls: string[] = [];
  const transport: SmtpTransport = {
    connect: async ({ tls }) => {
      calls.push(tls ? 'connect tls' : 'connect plain');
      return new Promise((resolve) => {
        const socket = connect(port, '127.0.0.1', () => resolve(socket));
      });
    },
    upgrade: async (socket) => (calls.push('upgrade'), socket),
  };
  return { transport, calls };
}

function converse(socket: Socket, replies: Script, seen: { commands: string[]; data: string[] }) {
  const state = { buffer: '', data: undefined as string[] | undefined };
  socket.write('220 fake.example ESMTP\r\n');
  socket.on('data', (chunk) => {
    const lines = (state.buffer + chunk.toString('utf8')).split('\r\n');
    state.buffer = lines.pop() ?? '';
    lines.forEach((line) => answer(socket, line, state, replies, seen));
  });
  socket.on('error', () => {});
}

function answer(
  socket: Socket,
  line: string,
  state: { data: string[] | undefined },
  replies: Script,
  seen: { commands: string[]; data: string[] },
): void {
  if (state.data && line !== '.') return void state.data.push(line);
  if (state.data) {
    seen.data.push(state.data.join('\r\n'));
    state.data = undefined;
    return void socket.write('250 queued\r\n');
  }
  seen.commands.push(line);
  const verb = line.split(' ')[0]?.toUpperCase() ?? '';
  const reply = replies[verb] ?? '500 unknown';
  if (verb === 'DATA' && reply.startsWith('354')) state.data = [];
  socket.write(`${reply}\r\n`);
  if (verb === 'QUIT') socket.end();
}
