import type { Notification } from '@tolva/plugin';
import { afterEach, describe, expect, it } from 'vitest';
import { emailNotifier } from './index.ts';
import { fakeSmtp, fakeTransport, type Script } from './smtp.fixtures.ts';

const notification: Notification = {
  title: 'o/r pull/7 needs a decision',
  digest: false,
  items: [
    {
      ...{ key: 'decision/9f2c/h1', reason: 'decision', repo: 'o/r', subject: 'pull/7' },
      ...{ text: 'Accept 2,428 changed lines over 1,000?', where: 'pull/7', at: '2026-11-30' },
    },
  ],
};

const env = { SMTP_USER: 'bot@example.com', SMTP_PASSWORD: 'pa55word' };
const channel = {
  ...{ host: 'smtp.example.com', from: 'tolva@example.com', to: ['owner@example.com'] },
  ...{ userEnv: 'SMTP_USER', passwordEnv: 'SMTP_PASSWORD' },
};

const token = Buffer.from('\0bot@example.com\0pa55word').toString('base64');

const servers: { close(): Promise<void> }[] = [];
afterEach(async () => {
  await Promise.all(servers.splice(0).map((server) => server.close()));
});

async function sent(config: Record<string, unknown> = channel, script: Script = {}) {
  const server = await fakeSmtp(script);
  servers.push(server);
  const { transport, calls } = fakeTransport(server.port);
  const notifier = emailNotifier({ env, transport, name: 'host.test' });
  const result = notifier.send(notification, { config, fetch }).then(
    () => undefined,
    (error: unknown) => String(error),
  );
  return { error: await result, server, calls };
}

describe('email notifier', () => {
  it('upgrades with STARTTLS before it authenticates, then delivers the message', async () => {
    const { error, server, calls } = await sent();
    expect(error).toBeUndefined();
    expect(calls).toEqual(['connect plain', 'upgrade']);
    expect(server.commands.slice(0, 7)).toEqual([
      ...['EHLO host.test', 'STARTTLS', 'EHLO host.test', `AUTH PLAIN ${token}`],
      ...['MAIL FROM:<tolva@example.com>', 'RCPT TO:<owner@example.com>', 'DATA'],
    ]);
    expect(server.data[0]).toContain('Subject: o/r pull/7 needs a decision');
  });

  it('connects over TLS on port 465 without STARTTLS', async () => {
    const { error, server, calls } = await sent({ ...channel, security: 'tls' });
    expect(error).toBeUndefined();
    expect(calls).toEqual(['connect tls']);
    expect(server.commands.slice(0, 2)).toEqual(['EHLO host.test', `AUTH PLAIN ${token}`]);
  });

  it('refuses to go on when the server offers no STARTTLS', async () => {
    const { error, server } = await sent(channel, { EHLO: '250-fake\r\n250 AUTH PLAIN' });
    expect(error).toBe('Error: email: SMTP server offers no STARTTLS');
    expect(server.commands).toEqual(['EHLO host.test']);
  });

  it('fails with the step and code only, never the credentials or the server text', async () => {
    const { error } = await sent(channel, { AUTH: '535 5.7.8 bad pa55word for bot@example.com' });
    expect(error).toBe('Error: email: SMTP AUTH answered 535');
  });

  it('sends every recipient and fails on one the server refuses', async () => {
    const config = { ...channel, to: ['a@example.com', 'b@example.com'] };
    const { error, server } = await sent(config, { RCPT: '550 no such user' });
    expect(error).toBe('Error: email: SMTP RCPT TO answered 550');
    expect(server.commands.at(-1)).toBe('RCPT TO:<a@example.com>');
  });

  it('sends without AUTH when the channel names no credentials', async () => {
    const { host, from, to } = channel;
    const { error, server } = await sent({ host, from, to });
    expect(error).toBeUndefined();
    expect(server.commands.some((line) => line.startsWith('AUTH'))).toBe(false);
  });

  it('fails without a connection, naming no host', async () => {
    const refused = async () => Promise.reject(new Error('ECONNREFUSED smtp.example.com'));
    const transport = { ...fakeTransport(1).transport, connect: refused };
    const notifier = emailNotifier({ env, transport });
    const error = await notifier.send(notification, { config: channel, fetch }).catch(String);
    expect(error).toBe('Error: email: SMTP connection closed, failed, or timed out');
  });

  it('paces a channel at fifteen minutes unless it sets intervalMinutes', () => {
    const notifier = emailNotifier();
    expect(notifier.interval?.(channel)).toBe(900_000);
    expect(notifier.interval?.({ ...channel, intervalMinutes: 60 })).toBe(3_600_000);
  });
});
