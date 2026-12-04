import type { Duplex } from 'node:stream';
import { connectionLost, replyReader, type ReplyReader } from './replies.ts';
import type { EmailSettings } from './settings.ts';

/** How a session reaches the server: injected, so tests talk to a fake one over plain sockets. */
export interface SmtpTransport {
  connect(target: { host: string; port: number; tls: boolean }): Promise<Duplex>;
  /** Wraps a connected socket in TLS after STARTTLS, verifying the server's certificate. */
  upgrade(socket: Duplex, host: string): Promise<Duplex>;
}

/** One message to deliver: the envelope and the RFC 5322 text. */
export interface Mail {
  from: string;
  to: string[];
  data: string;
}

interface Session {
  socket: Duplex;
  replies: ReplyReader;
}

/** The whole session's limit; the socket is destroyed after it, even once the server has the mail. */
const timeoutMs = 30_000;

/**
 * Delivers one message: EHLO, STARTTLS when asked, AUTH PLAIN only over TLS, then the envelope and
 * the data. Throws with the step and the reply code only, never the server's text or credentials.
 */
export async function deliver(
  settings: EmailSettings,
  mail: Mail,
  transport: SmtpTransport,
  name: string,
): Promise<void> {
  const target = { host: settings.host, port: settings.port, tls: settings.security === 'tls' };
  const socket = await transport.connect(target).catch(() => {
    throw new Error(connectionLost);
  });
  const session = { socket, replies: replyReader(socket) };
  setTimeout(() => session.socket.destroy(), timeoutMs).unref();
  await converse(session, settings, mail, transport, name).catch((error: unknown) => {
    session.socket.destroy();
    throw error;
  });
}

async function converse(
  session: Session,
  settings: EmailSettings,
  mail: Mail,
  transport: SmtpTransport,
  name: string,
): Promise<void> {
  await expect(session, 'greeting', [220]);
  const offered = await secured(session, settings, transport, name);
  if (settings.credentials) await authenticate(session, settings.credentials, offered);
  await command(session, `MAIL FROM:<${mail.from}>`, 'MAIL FROM', [250]);
  for (const to of mail.to) await command(session, `RCPT TO:<${to}>`, 'RCPT TO', [250, 251]);
  await command(session, 'DATA', 'DATA', [354]);
  await command(session, `${dotStuffed(mail.data)}\r\n.`, 'message', [250]);
  session.socket.end('QUIT\r\n');
}

/** The extensions the server offers over TLS, after upgrading the connection when asked. */
async function secured(
  session: Session,
  settings: EmailSettings,
  transport: SmtpTransport,
  name: string,
): Promise<string[]> {
  const offered = await hello(session, name);
  if (settings.security === 'tls') return offered;
  if (!offered.includes('STARTTLS')) throw new Error('email: SMTP server offers no STARTTLS');
  await command(session, 'STARTTLS', 'STARTTLS', [220]);
  session.replies.detach();
  session.socket = await transport.upgrade(session.socket, settings.host).catch(() => {
    throw new Error('email: SMTP TLS upgrade failed');
  });
  session.replies = replyReader(session.socket);
  return hello(session, name);
}

async function hello(session: Session, name: string): Promise<string[]> {
  const reply = await command(session, `EHLO ${name}`, 'EHLO', [250]);
  return reply.lines.slice(1).map((line) => line.toUpperCase());
}

async function authenticate(
  session: Session,
  { user, password }: { user: string; password: string },
  offered: string[],
): Promise<void> {
  const plain = offered.some((line) => /^AUTH\b.*\bPLAIN\b/.test(line));
  if (!plain) throw new Error('email: SMTP server offers no AUTH PLAIN');
  const token = Buffer.from(`\0${user}\0${password}`, 'utf8').toString('base64');
  await command(session, `AUTH PLAIN ${token}`, 'AUTH', [235]);
}

async function command(session: Session, line: string, step: string, codes: number[]) {
  session.socket.write(`${line}\r\n`);
  return expect(session, step, codes);
}

async function expect(session: Session, step: string, codes: number[]) {
  const reply = await session.replies.next();
  if (!codes.includes(reply.code)) throw new Error(`email: SMTP ${step} answered ${reply.code}`);
  return reply;
}

/** The data with a dot doubled at the start of each line, as SMTP's transparency asks. */
export function dotStuffed(data: string): string {
  return data.replace(/(^|\r\n)\./g, '$1..');
}
