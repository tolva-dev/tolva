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

  it('reads the scheduler policy and rejects unknown tiers', async () => {
    const scheduler =
      'scheduler:\n  tiers: [people-waiting, merge-ready]\n  defaultingWindowHours: 12\n';
    const config = await loadConfig(fakeIo({ '/work/.tolva/config.yml': scheduler }));
    expect(config.repo?.scheduler).toEqual({
      tiers: ['people-waiting', 'merge-ready'],
      defaultingWindowHours: 12,
    });
    const unknown = 'scheduler:\n  tiers: [soon]\n';
    const invalid = await loadConfig(fakeIo({ '/work/.tolva/config.yml': unknown }));
    expect(invalid.issues).toHaveLength(1);
  });

  it('reads the rank switches per repository and the machine budget from the owner', async () => {
    const config = await loadConfig(
      fakeIo({
        '/work/.tolva/config.yml': 'scheduler:\n  rank: { improve: true, max: 5 }\n',
        '/home/user/.config/tolva/config.yml':
          'scheduler: { budget: { calls: 40, costUsd: 10 } }\n',
      }),
    );
    expect(config.repo?.scheduler?.rank).toEqual({ improve: true, max: 5 });
    expect(config.owner?.scheduler?.budget).toEqual({ calls: 40, costUsd: 10 });
    const unknown = 'scheduler:\n  rank: { everything: true }\n';
    const invalid = await loadConfig(fakeIo({ '/work/.tolva/config.yml': unknown }));
    expect(invalid.issues).toHaveLength(1);
  });

  it('reads budgets and write limits in both layers and rejects unknown limits', async () => {
    const owner = [
      'agents:',
      '  budget: { timeoutMs: 600000, maxCostUsd: 1.5, kinds: { review: { timeoutMs: 300000 } } }',
      'writes: { limits: { comment: 2 } }',
    ].join('\n');
    const repo =
      'agents: { budget: { daily: { calls: 10, kinds: { review: { costUsd: 2 } } } } }\n';
    const config = await loadConfig(
      fakeIo({ '/home/user/.config/tolva/config.yml': owner, '/work/.tolva/config.yml': repo }),
    );
    expect(config.owner?.agents?.budget).toEqual({
      timeoutMs: 600000,
      maxCostUsd: 1.5,
      kinds: { review: { timeoutMs: 300000 } },
    });
    expect(config.owner?.writes?.limits).toEqual({ comment: 2 });
    expect(config.repo?.agents?.budget?.daily).toEqual({
      calls: 10,
      kinds: { review: { costUsd: 2 } },
    });
    const unknown =
      'writes: { limits: { push: 1 } }\nagents: { budget: { kinds: { nope: {} } } }\n';
    const invalid = await loadConfig(fakeIo({ '/work/.tolva/config.yml': unknown }));
    expect(invalid.issues).toHaveLength(1);
  });

  it.each([
    [
      'forges.github',
      'forges:\n  github:\n    app: { id: 123 }\n',
      { forges: { github: { app: { id: 123 } } } },
    ],
    [
      'the deprecated github section',
      'github:\n  app: { id: 123 }\n',
      { github: { app: { id: 123 } } },
    ],
  ])('reads %s from the owner layer alone', async (_, owner, expected) => {
    const io = fakeIo({ '/home/user/.config/tolva/config.yml': owner });
    expect(await loadOwnerConfig(io)).toEqual(expected);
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
