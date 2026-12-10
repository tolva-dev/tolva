import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import type { Config } from '@tolva/runtime/config/config.ts';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';
import { daemonClone } from '../repository-root.fixtures.ts';
import { forgeSites } from './forge-sites.ts';
import type { Reader } from './ui/read.ts';

async function reader(env: Record<string, string>, repositories: string[] = []): Promise<Reader> {
  const cwd = await temporaryDirectory('tolva-serve-cwd-');
  const config = { owner: { repositories }, repo: undefined, issues: [] } as unknown as Config;
  return { cwd, env, home: cwd, config, invoke: async () => ({ code: 0, output: '', run: 'r' }) };
}

describe('forgeSites', () => {
  it('builds each site from the clone origin, without asking the forge', async () => {
    const { env, root } = await daemonClone('g/sub/p');
    execFileSync('git', ['-C', root, 'remote', 'add', 'origin', 'git@gitlab.com:g/sub/p.git']);
    const sites = await forgeSites(await reader(env), ['g/sub/p']);
    expect(sites.get('g/sub/p')?.web.pull).toBe(
      'https://gitlab.com/g/sub/p/-/merge_requests/{number}',
    );
  });

  it('falls back to the owner config, and leaves out repositories it cannot place', async () => {
    const { env } = await daemonClone('other/clone');
    const sites = await forgeSites(await reader(env, ['o/r']), ['o/r', 'x/y', '../escape']);
    expect(sites.get('o/r')?.web.issue).toBe('https://github.com/o/r/issues/{number}');
    expect([...sites.keys()]).toEqual(['o/r']);
  });
});
