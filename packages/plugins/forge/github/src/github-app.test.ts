import { createVerify } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { app, authorizationOf, callsTo, fakeGitHub, keys, repo, start } from './app.fixtures.ts';
import { appJwt } from './app-jwt.ts';
import { appPermissions } from './app-manifest.ts';
import { appAuth } from './github-app.ts';

function decode(part: string | undefined): Record<string, unknown> {
  return JSON.parse(Buffer.from(part ?? '', 'base64url').toString()) as Record<string, unknown>;
}

function verifies(jwt: string): boolean {
  const [header, payload, signature = ''] = jwt.split('.');
  const verifier = createVerify('RSA-SHA256').update(`${header}.${payload}`);
  return verifier.verify(keys.publicKey, signature, 'base64url');
}

describe('appJwt', () => {
  it('signs an RS256 token issued by the app that expires within ten minutes', () => {
    const jwt = appJwt('123', keys.privateKey, start);
    const [header, payload] = jwt.split('.');
    expect(decode(header)).toEqual({ alg: 'RS256', typ: 'JWT' });
    const claims = decode(payload);
    expect(claims).toEqual({ iat: start / 1000 - 60, exp: start / 1000 + 540, iss: 123 });
    expect(verifies(jwt)).toBe(true);
  });

  it('keeps a client id as the issuer and rejects a tampered payload', () => {
    const jwt = appJwt('Iv1.abc', keys.privateKey, start);
    expect(decode(jwt.split('.')[1]).iss).toBe('Iv1.abc');
    const [header, , signature] = jwt.split('.');
    const forged = Buffer.from(JSON.stringify({ iss: 1 })).toString('base64url');
    expect(verifies(`${header}.${forged}.${signature}`)).toBe(false);
  });
});

describe('appAuth', () => {
  it('finds the installation, mints its token, and names the bot user', async () => {
    const fetch = fakeGitHub();
    const access = await appAuth({ fetch, now: () => start }).access(app, repo);
    expect(access).toEqual({
      slug: 'tolva-bot',
      installation: {
        id: 7,
        token: 'ghs_1',
        bot: { name: 'tolva-bot[bot]', email: '99+tolva-bot[bot]@users.noreply.github.com' },
        permissions: appPermissions,
      },
    });
    const lookup = callsTo(fetch, '/repos/o/r/installation')[0];
    expect(verifies(authorizationOf(lookup).replace('Bearer ', ''))).toBe(true);
    expect(authorizationOf(callsTo(fetch, '/users/tolva-bot%5Bbot%5D')[0])).toBe('Bearer ghs_1');
  });

  it('reuses the token until shortly before it expires, then mints another', async () => {
    const fetch = fakeGitHub();
    let now = start;
    const auth = appAuth({ fetch, now: () => now });
    await auth.access(app, repo);
    now = start + 50 * 60_000;
    expect((await auth.access(app, repo)).installation?.token).toBe('ghs_1');
    expect(callsTo(fetch, '/app')).toHaveLength(1);
    now = start + 56 * 60_000;
    expect((await auth.access(app, repo)).installation?.token).toBe('ghs_2');
    expect(callsTo(fetch, '/repos/o/r/installation')).toHaveLength(1);
  });

  it('reports an app that is not installed on the repository', async () => {
    const fetch = fakeGitHub({ installed: false });
    expect(await appAuth({ fetch }).access(app, repo)).toEqual({ slug: 'tolva-bot' });
    expect(callsTo(fetch, '/access_tokens')).toHaveLength(0);
  });

  it('fails when GitHub rejects the app', async () => {
    const fetch = fakeGitHub({ appStatus: 401 });
    await expect(appAuth({ fetch }).access(app, repo)).rejects.toThrow(
      'GitHub GET /app failed: 401',
    );
  });
});
