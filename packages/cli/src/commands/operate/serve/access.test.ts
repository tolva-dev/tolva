import type { IncomingMessage } from 'node:http';
import { describe, expect, it } from 'vitest';
import { accessOf, actionRefusal, hostAllowed } from './access.ts';
import { decideArgv } from './actions.ts';
import { page } from './page.ts';

const token = 't'.repeat(64);
const random = () => token;
const request = (headers: Record<string, string>) => ({ headers }) as unknown as IncomingMessage;

describe('accessOf', () => {
  it.each([
    ['127.0.0.1', undefined, { loopback: true, token, embed: true }],
    ['::1', undefined, { loopback: true, token, embed: true }],
    [
      'localhost',
      { token: 'c'.repeat(32) },
      { loopback: true, token: 'c'.repeat(32), embed: true },
    ],
    ['0.0.0.0', undefined, { loopback: false, embed: false }],
    ['0.0.0.0', { token: 'c'.repeat(32) }, { loopback: false, embed: false }],
    ['0.0.0.0', { remoteActions: true }, { loopback: false, embed: false }],
    [
      '0.0.0.0',
      { remoteActions: true, token: 'c'.repeat(32) },
      { loopback: false, token: 'c'.repeat(32), embed: false },
    ],
  ])('%s with %j', (host, config, expected) => {
    expect(accessOf(host, config, random)).toEqual({ host, ...expected });
  });
});

describe('hostAllowed', () => {
  const loopback = accessOf('127.0.0.1', undefined, random);
  it.each([
    ['127.0.0.1:80', true],
    ['localhost:80', true],
    ['[::1]:80', true],
    ['127.0.0.1:81', false],
    ['evil.example:80', false],
  ])('on loopback, Host %s', (host, allowed) => {
    expect(hostAllowed(loopback, request({ host }), 80)).toBe(allowed);
  });

  it('allows any Host on another interface', () => {
    const remote = accessOf('0.0.0.0', undefined, random);
    expect(hostAllowed(remote, request({ host: 'box.lan:80' }), 80)).toBe(true);
  });
});

describe('actionRefusal', () => {
  const loopback = accessOf('127.0.0.1', undefined, random);
  const same = { host: '127.0.0.1:80', origin: 'http://127.0.0.1:80' };
  it.each([
    ['the page with the token', { ...same, 'x-tolva-token': token }, undefined],
    ['no token', same, 'missing or wrong x-tolva-token'],
    ['a wrong token', { ...same, 'x-tolva-token': 'x' }, 'missing or wrong x-tolva-token'],
    [
      'no origin',
      { host: same.host, 'x-tolva-token': token },
      'the request comes from another origin',
    ],
    [
      'another origin',
      { ...same, origin: 'https://evil.example', 'x-tolva-token': token },
      'the request comes from another origin',
    ],
  ])('%s', (_, headers, refusal) => {
    expect(actionRefusal(loopback, request(headers))).toBe(refusal);
  });

  it('refuses every action when actions are off', () => {
    const off = accessOf('0.0.0.0', undefined, random);
    const headers = { host: 'box:80', origin: 'http://box:80', 'x-tolva-token': token };
    expect(actionRefusal(off, request(headers))).toBe('owner actions are off on this host');
  });
});

describe('decideArgv', () => {
  it.each([
    [{ verb: 'reject' }, false, ['5', 'reject']],
    [{ verb: 'accept', argument: 'fp' }, false, ['5', 'accept', 'fp']],
    [{ verb: 'drop', reason: ' not  now ' }, true, ['5', 'drop', 'not', 'now']],
    [
      { verb: 'accept', argument: '--dry-run', reason: '-x' },
      false,
      ['5', 'accept', '--dry-run', '-x'],
    ],
  ])('%j', (words, dryRun, positionals) => {
    const argv = decideArgv({ repo: 'o/r', number: 5, ...words }, dryRun);
    const flags = ['stage:decide', '--json', ...(dryRun ? ['--dry-run'] : []), '--'];
    expect(argv).toEqual([...flags, ...positionals]);
  });
});

describe('page', () => {
  it('carries the token only when given one, escaped', () => {
    expect(page({ actions: true, token: '"<x>' })).toContain(
      '<meta name="tolva-token" content="&quot;&lt;x&gt;">',
    );
    const remote = page({ actions: true });
    expect(remote).not.toContain('tolva-token" content');
    expect(remote).toContain('<input id="token" type="password"');
    expect(page({ actions: false })).toContain('<body data-actions="false">');
  });
});
