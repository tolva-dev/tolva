import { describe, expect, it } from 'vitest';
import { emailInterval, emailSettings } from './settings.ts';

const base = { host: 'smtp.example.com', from: 'tolva@example.com', to: 'owner@example.com' };
const env = { SMTP_USER: 'bot', SMTP_PASSWORD: 'pa55word' };

describe('emailSettings', () => {
  it('defaults to STARTTLS on port 587 and reads credentials from the named variables', () => {
    const config = { ...base, userEnv: 'SMTP_USER', passwordEnv: 'SMTP_PASSWORD' };
    expect(emailSettings(config, env)).toEqual({
      ...{ host: 'smtp.example.com', port: 587, security: 'starttls', from: 'tolva@example.com' },
      ...{ to: ['owner@example.com'], credentials: { user: 'bot', password: 'pa55word' } },
    });
  });

  it('uses port 465 for TLS unless a port is given', () => {
    expect(emailSettings({ ...base, security: 'tls' }, env).port).toBe(465);
    expect(emailSettings({ ...base, security: 'tls', port: 2465 }, env).port).toBe(2465);
  });

  it.each([
    ['a password in the config', { password: 'x' }, 'never password in the config'],
    ['a user in the config', { user: 'x' }, 'never user in the config'],
    [
      'an unset variable',
      { userEnv: 'SMTP_USER', passwordEnv: 'NOPE' },
      'names NOPE, which is not set',
    ],
    ['one variable of two', { passwordEnv: 'SMTP_PASSWORD' }, 'needs userEnv'],
    ['plain SMTP', { security: 'none' }, 'needs security as tls or starttls'],
    ['a bad port', { port: 70_000 }, 'needs port as a TCP port number'],
    ['no recipient', { to: [] }, 'needs to in notifications.channels'],
    ['a header in an address', { to: 'a@b.c\r\nBcc: x@y.z' }, 'needs to as plain addresses'],
    ['no host', { host: '' }, 'needs host'],
  ])('refuses %s', (_name, overrides, message) => {
    expect(() => emailSettings({ ...base, ...overrides }, env)).toThrow(message);
  });

  it('never puts a credential value in an error', () => {
    const config = { ...base, password: 'hunter22' };
    expect(() => emailSettings(config, env)).toThrow(/^(?!.*hunter22)/);
  });
});

describe('emailInterval', () => {
  it.each([
    [{}, 900_000],
    [{ intervalMinutes: 1 }, 60_000],
  ])('paces %o at %i ms', (config, expected) => {
    expect(emailInterval(config)).toBe(expected);
  });

  it.each([[0], [1.5], ['5']])('refuses intervalMinutes %o', (intervalMinutes) => {
    expect(() => emailInterval({ intervalMinutes })).toThrow('needs intervalMinutes');
  });
});
