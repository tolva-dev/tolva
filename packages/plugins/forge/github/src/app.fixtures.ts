import { generateKeyPairSync } from 'node:crypto';
import { vi } from 'vitest';
import { appPermissions } from './app-manifest.ts';
import type { Fetch } from './client.ts';

export const keys = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

export const app = { id: '123', privateKey: keys.privateKey };
export const repo = { owner: 'o', name: 'r' };
export const start = Date.parse('2026-11-30T00:00:00Z');

/** A fake GitHub that knows one app installed on o/r and mints numbered tokens. */
export function fakeGitHub({
  installed = true,
  appStatus = 200,
  permissions = appPermissions as Record<string, string>,
} = {}) {
  let minted = 0;
  const routes: Record<string, () => Response> = {
    'GET /app': () => json({ slug: 'tolva-bot' }, appStatus),
    'GET /repos/o/r/installation': () => json({ id: 7, permissions }, installed ? 200 : 404),
    'POST /app/installations/7/access_tokens': () =>
      json({ token: `ghs_${++minted}`, expires_at: new Date(start + 3600_000).toISOString() }),
    'GET /users/tolva-bot%5Bbot%5D': () => json({ id: 99, login: 'tolva-bot[bot]' }),
  };
  return vi.fn<Fetch>(async (url, init) => {
    const route = routes[`${init.method} ${url.replace('https://api.github.com', '')}`];
    return route ? route() : json({ message: 'Not Found' }, 404);
  });
}

export function callsTo(fetch: ReturnType<typeof fakeGitHub>, path: string) {
  return fetch.mock.calls.filter(([url]) => url.endsWith(path));
}

export function authorizationOf(call: Parameters<Fetch> | undefined): string {
  return (call?.[1].headers as Record<string, string>).authorization ?? '';
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}
