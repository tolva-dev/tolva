import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MissingTokenError, type AppAccess, type AppAuth } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../io.fixtures.ts';
import { run } from '../run.ts';
import { doctorCommand } from './doctor.ts';
import { originProbe } from './doctor-identity.ts';

const bot = { name: 'tolva-bot[bot]', email: '99+tolva-bot[bot]@users.noreply.github.com' };
const installed: AppAccess = { slug: 'tolva-bot', installation: { id: 7, token: 'ghs', bot } };
const keyPath = join(await mkdtemp(join(tmpdir(), 'tolva-key-')), 'app.pem');
await writeFile(keyPath, 'not a real key');
const appEnv = { TOLVA_APP_ID: '123', TOLVA_APP_PRIVATE_KEY_PATH: keyPath, GH_TOKEN: 'user' };

async function doctor(env: Record<string, string>, access?: () => Promise<AppAccess>) {
  const auth: AppAuth = { access: vi.fn(access ?? (async () => installed)) };
  const command = doctorCommand(originProbe(auth, async () => ({ owner: 'o', name: 'r' })));
  const io = fakeIo({}, { env });
  const code = await run(['repo:doctor', '--json'], [command], io);
  const { result } = JSON.parse(io.out[0] as string);
  return { code, check: result.checks.at(-1), identity: result.identity, auth };
}

describe('repo:doctor identity', () => {
  it('reports the app and its installation on the repository', async () => {
    const { code, check, identity } = await doctor(appEnv);
    expect(code).toBe(0);
    expect(check.detail).toBe('GitHub App tolva-bot (installation 7) on o/r');
    expect(identity).toEqual({ kind: 'app', slug: 'tolva-bot', installationId: 7, bot });
  });

  it('flags an app that is not installed and names the fallback token', async () => {
    const { code, check, identity } = await doctor(appEnv, async () => ({ slug: 'tolva-bot' }));
    expect(code).toBe(1);
    expect(check.detail).toBe(
      'GitHub App tolva-bot is not installed on o/r; acting as the user token from GH_TOKEN',
    );
    expect(check.fix).toBe('Install the GitHub App tolva-bot on o/r');
    expect(identity.kind).toBe('user');
  });

  it('reports the user token source without reaching the app', async () => {
    const { code, check, auth } = await doctor({ GITHUB_TOKEN: 'user' });
    expect(code).toBe(0);
    expect(check).toEqual({ id: 'identity', status: 'ok', detail: 'user token from GITHUB_TOKEN' });
    expect(auth.access).not.toHaveBeenCalled();
  });

  it('warns without failing when no GitHub credentials are configured', async () => {
    const command = doctorCommand(
      originProbe(
        undefined,
        async () => ({ owner: 'o', name: 'r' }),
        async () => {
          throw new MissingTokenError();
        },
      ),
    );
    const io = fakeIo();
    expect(await run(['repo:doctor', '--json'], [command], io)).toBe(0);
    const check = JSON.parse(io.out[0] as string).result.checks.at(-1);
    expect(check.status).toBe('warning');
    expect(check.detail).toBe('no GitHub credentials; commands that reach GitHub will fail');
  });

  it('reports an app GitHub rejects', async () => {
    const { code, check, identity } = await doctor(appEnv, async () => {
      throw new Error('GitHub GET /app failed: 401');
    });
    expect(code).toBe(1);
    expect(check.detail).toBe('GitHub GET /app failed: 401');
    expect(identity).toBeUndefined();
  });
});
