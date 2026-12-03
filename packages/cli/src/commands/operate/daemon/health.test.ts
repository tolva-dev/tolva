import { createServer } from 'node:net';
import { describe, expect, it } from 'vitest';
import type { Command } from '../../../runtime/cli/command.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { run } from '../../../runtime/cli/run.ts';
import { healthState, startHealth } from './health.ts';
import { daemonCommandWith } from './index.ts';

async function freePort(): Promise<number> {
  const server = createServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as { port: number };
  await new Promise((resolve) => server.close(resolve));
  return port;
}

describe('startHealth', () => {
  it('reports the daemon state, and 503 once passes stall', async () => {
    const state = healthState(new Date('2026-01-01T00:00:00Z'));
    const server = await startHealth(0, state, 1000);
    const { port } = server.address() as { port: number };
    const url = `http://127.0.0.1:${port}`;
    const stalled = await fetch(`${url}/health`);
    expect([stalled.status, (await stalled.json()).status]).toEqual([503, 'stalled']);
    Object.assign(state, { passes: 3, lastPassAt: new Date().toISOString() });
    const ok = await fetch(`${url}/health`);
    expect(await ok.json()).toMatchObject({ status: 'ok', passes: 3, errors: 0 });
    expect((await fetch(`${url}/other`)).status).toBe(404);
    expect((await fetch(`${url}/status`)).status).toBe(404);
    server.close();
  });

  it('serves the full status at /status when given', async () => {
    const state = healthState();
    const server = await startHealth(0, state, 1000, () => ({ state: 'draining', running: [] }));
    const { port } = server.address() as { port: number };
    const status = await fetch(`http://127.0.0.1:${port}/status`);
    expect(await status.json()).toEqual({ state: 'draining', running: [] });
    server.close();
  });
});

describe('operate:daemon --health', () => {
  it('serves health while it runs and rejects a bad port', async () => {
    const config = { '/home/user/.config/tolva/config.yml': 'repositories: [o/r]\n' };
    const port = await freePort();
    let seen: unknown;
    const forge = fakeForge({
      openPullRequests: async () => {
        seen = await (await fetch(`http://127.0.0.1:${port}/health`)).json();
        return [];
      },
    });
    const command = daemonCommandWith({
      clone: async () => '/clone',
      forgeFor: async () => forge,
      openLog: () => openRunLog(':memory:'),
      writeStatus: async () => undefined,
    });
    const io = fakeIo(config);
    expect(
      await run(['operate:daemon', '--once', '--health', String(port)], [command as Command], io),
    ).toBe(0);
    expect(seen).toMatchObject({ status: 'ok', passes: 0 });
    const bad = fakeIo(config);
    expect(
      await run(['operate:daemon', '--once', '--health', 'x'], [command as Command], bad),
    ).toBe(2);
    expect(bad.err[0]).toContain('--health must be a positive integer');
  });
});
