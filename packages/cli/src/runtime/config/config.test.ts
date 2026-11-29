import { describe, expect, it } from 'vitest';
import { loadConfig, loadOwnerConfig, ownerConfigPath } from './config.ts';
import { fakeIo } from '../cli/io.fixtures.ts';

describe('loadConfig', () => {
  it('returns empty layers when no files exist', async () => {
    expect(await loadConfig(fakeIo())).toEqual({ repo: undefined, owner: undefined, issues: [] });
  });

  it('reads the repository and owner layers', async () => {
    const io = fakeIo({
      '/work/.tolva/config.yml': 'commands:\n  test: pnpm test\n',
      '/home/user/.config/tolva/config.yml': 'repositories: [o/r]\n',
    });
    const config = await loadConfig(io);
    expect(config.repo?.commands).toEqual({ test: 'pnpm test' });
    expect(config.owner?.repositories).toEqual(['o/r']);
  });

  it('reads the GitHub App from the owner layer alone', async () => {
    const owner = 'github:\n  app:\n    id: 123\n    privateKeyPath: ~/tolva.pem\n';
    const io = fakeIo({ '/home/user/.config/tolva/config.yml': owner });
    expect(await loadOwnerConfig(io)).toEqual({
      github: { app: { id: 123, privateKeyPath: '~/tolva.pem' } },
    });
    expect(await loadOwnerConfig(fakeIo())).toBeUndefined();
  });

  it('reports invalid YAML and unknown keys as issues', async () => {
    const io = fakeIo({
      '/work/.tolva/config.yml': 'commands: [',
      '/home/user/.config/tolva/config.yml': 'agents: { order: [claude], extra: 1 }\n',
    });
    const config = await loadConfig(io);
    expect(config.issues.map((issue) => issue.path)).toEqual([
      '/work/.tolva/config.yml',
      '/home/user/.config/tolva/config.yml',
    ]);
  });

  it('propagates unexpected read errors', async () => {
    const io = fakeIo({}, { readFile: async () => Promise.reject(new Error('EACCES')) });
    await expect(loadConfig(io)).rejects.toThrow('EACCES');
  });
});

describe('ownerConfigPath', () => {
  it('prefers TOLVA_CONFIG, then XDG_CONFIG_HOME', () => {
    const io = fakeIo();
    expect(ownerConfigPath({ ...io, env: { TOLVA_CONFIG: '/c.yml' } })).toBe('/c.yml');
    expect(ownerConfigPath({ ...io, env: { XDG_CONFIG_HOME: '/x' } })).toBe('/x/tolva/config.yml');
  });
});
