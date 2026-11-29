import { CredentialError, MissingCredentialError, type Credential } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import type { Origin } from '../../../runtime/forge/forge.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { doctorCommand } from './index.ts';
import { originProbe } from './identity.ts';

const bot = { name: 'tolva-bot[bot]', email: '99+tolva-bot[bot]@users.noreply.github.com' };
const appIdentity = { kind: 'app', slug: 'tolva-bot', installationId: 7, bot } as const;
const origin = async () => ({ provider: builtins.forges[0] as Origin['provider'], repo });
const repo = { owner: 'o', name: 'r' };

async function doctor(credential: () => Promise<Credential>, env: Record<string, string> = {}) {
  const credentialOf = vi.fn(credential);
  const command = doctorCommand(originProbe(origin, credentialOf));
  const io = fakeIo({}, { env });
  const code = await run(['repo:doctor', '--json'], [command], io);
  const { result } = JSON.parse(io.out[0] as string);
  return { code, check: result.checks.at(-1), identity: result.identity, credentialOf };
}

const credentialOf = (overrides: Partial<Credential>) => async (): Promise<Credential> => ({
  identity: appIdentity,
  token: async () => 'ghs',
  description: 'GitHub App tolva-bot (installation 7) on o/r',
  ...overrides,
});

describe('repo:doctor identity', () => {
  it('reports who the forge acts as', async () => {
    const { code, check, identity } = await doctor(credentialOf({}));
    expect(code).toBe(0);
    expect(check.detail).toBe('GitHub App tolva-bot (installation 7) on o/r');
    expect(identity).toEqual(appIdentity);
  });

  it('flags the problem the forge reports with its fix', async () => {
    const problem = { detail: 'app not installed', fix: 'Install it' };
    const user = { kind: 'user', source: 'GH_TOKEN', uninstalledApp: 'tolva-bot' } as const;
    const { code, check, identity } = await doctor(credentialOf({ identity: user, problem }));
    expect(code).toBe(1);
    expect(check).toMatchObject({
      status: 'problem',
      detail: 'app not installed',
      fix: 'Install it',
    });
    expect(identity.kind).toBe('user');
  });

  it('resolves the user token through the matching forge', async () => {
    const command = doctorCommand(originProbe(origin));
    const io = fakeIo({}, { env: { GITHUB_TOKEN: 'user' } });
    expect(await run(['repo:doctor', '--json'], [command], io)).toBe(0);
    const check = JSON.parse(io.out[0] as string).result.checks.at(-1);
    expect(check).toEqual({ id: 'identity', status: 'ok', detail: 'user token from GITHUB_TOKEN' });
  });

  it('warns without failing when no credentials are configured', async () => {
    const missing = new MissingCredentialError('none', 'Set a token', 'no credentials');
    const { code, check } = await doctor(async () => Promise.reject(missing));
    expect(code).toBe(0);
    expect(check).toMatchObject({
      status: 'warning',
      detail: 'no credentials',
      fix: 'Set a token',
    });
  });

  it('reports a credential the forge rejects', async () => {
    const rejected = new CredentialError('GitHub GET /app failed: 401', 'Check the app');
    const { code, check, identity } = await doctor(async () => Promise.reject(rejected));
    expect(code).toBe(1);
    expect(check).toMatchObject({ detail: 'GitHub GET /app failed: 401', fix: 'Check the app' });
    expect(identity).toBeUndefined();
  });
});
