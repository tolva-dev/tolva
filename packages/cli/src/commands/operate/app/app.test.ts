import { readFile, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AppSetup } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import type { Registry } from '../../../runtime/registry.ts';
import { appCommand } from './index.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';

const privateKey = 'fake private key: secret\n';

function fakeSetup(): AppSetup {
  return {
    manifest: ({ name, redirectUrl }) => ({ name, redirect: redirectUrl, permissions: ['all'] }),
    form: (request, state) => ({
      action: `https://forge.test/new?state=${state}`,
      fields: { manifest: JSON.stringify({ ...request, quote: '"<&>' }) },
    }),
    convert: vi.fn(async () => ({ id: '42', slug: 'tolva-o', privateKey })),
    installUrl: (slug) => `https://forge.test/apps/${slug}/install`,
    settings: ({ id, privateKeyPath }) => ({ app: { id: Number(id), privateKeyPath } }),
  };
}

async function setUp(...args: string[]) {
  const dir = await temporaryDirectory('tolva-app-');
  const config = join(dir, 'tolva', 'config.yml');
  const setup = fakeSetup();
  const forges = [{ id: 'fake', matches: () => undefined, open: vi.fn(), appSetup: setup }];
  const io = fakeIo({}, { env: { TOLVA_CONFIG: config, USER: 'me' } });
  const command = appCommand(forges as unknown as Registry['forges']);
  const running = run(['operate:app', ...args], [command] as never, io);
  return { config, setup, io, running };
}

describe('operate:app', () => {
  it('prints the manifest on --dry-run and writes nothing', async () => {
    const { io, running, config } = await setUp('--dry-run', '--org', 'acme');
    expect(await running).toBe(0);
    const [manifest, planned] = (io.out[0] ?? '').split('\nEffects:\n');
    expect(planned).toContain('planned  write-file');
    expect(JSON.parse(manifest ?? '')).toEqual({
      name: 'tolva-acme',
      redirect: 'http://127.0.0.1/callback',
      permissions: ['all'],
    });
    await expect(stat(config)).rejects.toThrow('ENOENT');
  });

  it('converts a code, keeps the key private, and points the owner config at it', async () => {
    const { io, running, config, setup } = await setUp('--code', 'c0de', '--json');
    expect(await running).toBe(0);
    expect(setup.convert).toHaveBeenCalledWith('c0de');
    const keyPath = join(config, '..', 'tolva-o.private-key.pem');
    expect(await readFile(keyPath, 'utf8')).toBe(privateKey);
    expect((await stat(keyPath)).mode & 0o777).toBe(0o600);
    expect(await readFile(config, 'utf8')).toBe(
      `forges:\n  fake:\n    app:\n      id: 42\n      privateKeyPath: ${keyPath}\n`,
    );
    expect(io.out.join('\n')).not.toContain('secret');
    const envelope = JSON.parse(io.out[0] ?? '');
    expect(envelope.result).toMatchObject({
      app: { id: '42', slug: 'tolva-o' },
      installUrl: 'https://forge.test/apps/tolva-o/install',
    });
    expect(envelope.effects.map(({ kind }: { kind: string }) => kind)).toEqual([
      'register-app',
      'write-file',
      'write-file',
    ]);
  });

  it('keeps the rest of an existing owner config', async () => {
    const dir = await temporaryDirectory('tolva-app-');
    const config = join(dir, 'config.yml');
    await writeFile(
      config,
      '# mine\nrepositories: [o/r]\nforges:\n  fake:\n    app:\n      id: 1\n',
    );
    const forges = [{ id: 'fake', matches: () => undefined, open: vi.fn(), appSetup: fakeSetup() }];
    const io = fakeIo({}, { env: { TOLVA_CONFIG: config } });
    const command = appCommand(forges as unknown as Registry['forges']);
    await run(['operate:app', '--code', 'c'], [command] as never, io);
    const text = await readFile(config, 'utf8');
    expect(text).toContain(
      '# mine\nrepositories: [ o/r ]\nforges:\n  fake:\n    app:\n      id: 42\n',
    );
    expect(io.out[0]).toContain(
      'Install it on repositories: https://forge.test/apps/tolva-o/install',
    );
  });

  it('registers through a local page that posts the form and waits for the code', async () => {
    const { io, running, setup } = await setUp('--port', '0');
    await expect.poll(() => io.out[0]).toMatch(/^Open http:\/\/127\.0\.0\.1:\d+ in a browser/);
    const url = /http:\/\/127\.0\.0\.1:\d+/.exec(io.out[0] ?? '')?.[0] ?? '';
    const page = await (await fetch(url)).text();
    expect(page).toContain('&quot;&lt;&amp;&gt;');
    expect(page).toContain(`redirectUrl&quot;:&quot;${url}/callback`);
    const state = /state=([0-9a-f]+)/.exec(page)?.[1];
    expect((await fetch(`${url}/callback?code=x&state=wrong`)).status).toBe(400);
    expect((await fetch(`${url}/callback?code=good&state=${state}`)).status).toBe(200);
    expect(await running).toBe(0);
    expect(setup.convert).toHaveBeenCalledWith('good');
    expect(io.out.at(-1)).toContain('Registered the app tolva-o (id 42).');
  });

  it('fails without a forge that registers apps', async () => {
    const io = fakeIo();
    expect(await run(['operate:app', '--dry-run'], [appCommand([])] as never, io)).toBe(2);
  });
});
