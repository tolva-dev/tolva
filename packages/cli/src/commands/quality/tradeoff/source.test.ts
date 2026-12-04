import { describe, expect, it, vi } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { locateSource } from './source.ts';

const roots = vi.hoisted(() => ({
  repositoryRoot: vi.fn(),
  defaultBranchRef: vi.fn(async () => 'origin/HEAD'),
}));
vi.mock('../../operate/repository-root.ts', () => roots);
vi.mock('../../../runtime/config/policy.ts', () => ({
  revisionPolicy: vi.fn(async (ctx: CommandContext, ref: string) => ({ ...ctx, ref })),
}));

const ctx = { cwd: '/here' } as CommandContext;

describe('locateSource', () => {
  it('reads the working directory when no repository is found or named', async () => {
    roots.repositoryRoot.mockRejectedValueOnce(new Error('no forge'));
    expect(await locateSource(ctx, undefined)).toEqual({ repo: null, root: '/here', ctx });
  });

  it('reads the working directory when it is the named repository', async () => {
    roots.repositoryRoot.mockResolvedValueOnce({ repo: 'o/r', root: '/here' });
    expect(await locateSource(ctx, 'o/r')).toEqual({ repo: 'o/r', root: '/here', ctx });
  });

  it("reads the daemon's clone under its default branch's config", async () => {
    roots.repositoryRoot.mockResolvedValueOnce({ repo: 'o/r', root: '/clones/o/r' });
    const source = await locateSource(ctx, 'o/r');
    expect(source.root).toBe('/clones/o/r');
    expect(source.ctx).toMatchObject({ cwd: '/clones/o/r', ref: 'origin/HEAD' });
  });

  it('refuses a named repository with no checkout', async () => {
    roots.repositoryRoot.mockResolvedValueOnce(undefined);
    await expect(locateSource(ctx, 'o/r')).rejects.toThrow('no checkout of o/r');
  });

  it('passes on why a named repository cannot be located', async () => {
    roots.repositoryRoot.mockRejectedValueOnce(new Error('--repo must be owner/name'));
    await expect(locateSource(ctx, 'bad')).rejects.toThrow('--repo must be owner/name');
  });
});
