import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { originForge, personForge } from './forge.ts';

async function clone(origin: string) {
  const root = await temporaryDirectory('tolva-origin-');
  execFileSync('git', ['init', '-q', root]);
  execFileSync('git', ['-C', root, 'remote', 'add', 'origin', origin]);
  return { root, env: { TOLVA_CONFIG: join(root, 'absent.yml'), GH_TOKEN: 'token' } };
}

describe.each([
  ['originForge', originForge],
  ['personForge', personForge],
])('%s', (_name, open) => {
  it('opens the forge origin names, with the token from the environment', async () => {
    const { root, env } = await clone('https://github.com/acme/widget.git');
    const forge = await open(root, env);
    expect(forge.repo).toMatchObject({ owner: 'acme', name: 'widget' });
  });

  it('refuses an origin no registered forge recognizes', async () => {
    const { root, env } = await clone('https://example.invalid/acme/widget.git');
    await expect(open(root, env)).rejects.toThrow('matches no registered forge');
  });
});
