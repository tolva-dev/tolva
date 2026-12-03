import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { runPass, type PassDependencies } from './pass.ts';

const now = new Date('2026-12-01T00:00:00Z');
const quota = (remaining: number) => ({
  key: 'github:app:tolva:7',
  limit: 5000,
  remaining,
  resetAt: '2026-12-01T00:30:00.000Z',
  observedAt: now.toISOString(),
});

function deps(remaining: number, overrides: Partial<PassDependencies> = {}) {
  const events: Record<string, unknown>[] = [];
  const forge = fakeForge({
    openPullRequests: vi.fn(async () => [{ number: 1, headSha: 'a', headRef: 'x', draft: false }]),
    quota: () => quota(remaining),
  });
  const base: PassDependencies = {
    repositories: ['o/r'],
    loops: ['review', 'land'],
    jobs: 1,
    dryRun: false,
    agentRunners: [],
    clone: vi.fn(async (slug: string) => `/clones/${slug}`),
    forgeFor: vi.fn(async () => forge),
    readPolicy: vi.fn(async () => ({})),
    runCommand: vi.fn(async () => ({ code: 0, output: '{}' })),
    log: (event) => events.push(event),
    stopping: () => false,
    now: () => now,
    ...overrides,
  };
  return { deps: base, events, forge };
}

describe('runPass and the forge quota', () => {
  it('leaves a repository out until its exhausted quota resets', async () => {
    const { deps: d, events, forge } = deps(0);
    expect(await runPass(d)).toEqual([]);
    expect(forge.openPullRequests).not.toHaveBeenCalled();
    expect(events).toContainEqual({
      event: 'limited',
      repo: 'o/r',
      reason: 'quota',
      until: '2026-12-01T00:30:00.000Z',
    });
  });

  it('gives admission the quota as it is when each item is admitted', async () => {
    const admit = vi.fn(() => undefined);
    const { deps: d } = deps(120, { admit });
    await runPass(d);
    expect(admit).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'review' }),
      expect.objectContaining({ quota: quota(120), policy: {} }),
    );
  });
});
