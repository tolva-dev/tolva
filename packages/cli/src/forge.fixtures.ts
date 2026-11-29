import type { Forge } from '@tolva/forge';
import { vi } from 'vitest';

export function fakeForge(overrides: Partial<Forge> = {}): Forge {
  return {
    repo: { owner: 'o', name: 'r' },
    defaultBranch: async () => 'main',
    findOpenPullRequest: vi.fn(async () => undefined),
    createPullRequest: vi.fn(async () => ({ number: 3, url: 'https://github.com/o/r/pull/3' })),
    pullRequest: vi.fn(async () => {
      throw new Error('pullRequest not stubbed');
    }),
    checks: vi.fn(async () => []),
    setStatus: vi.fn(async () => undefined),
    upsertComment: vi.fn(async () => 'https://github.com/o/r/pull/1#issuecomment-1'),
    artifact: vi.fn(async () => undefined),
    ...overrides,
  };
}
