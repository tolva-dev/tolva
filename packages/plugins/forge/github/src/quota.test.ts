import { describe, expect, it, vi } from 'vitest';
import type { Fetch } from './client.ts';
import { githubForge } from './github.ts';
import type { Identity } from '@tolva/forge';
import { quotaOf, type QuotaStore } from './quota.ts';

const repo = { owner: 'o', name: 'r' };
const now = () => new Date('2026-12-01T00:00:00Z');
const identity: Identity = {
  kind: 'app',
  slug: 'tolva',
  installationId: 7,
  bot: { name: 'b', email: 'e' },
};

function answering(
  remaining: number,
  resource = 'core',
  body: unknown = { default_branch: 'main' },
) {
  const headers = {
    'x-ratelimit-limit': '5000',
    'x-ratelimit-remaining': String(remaining),
    'x-ratelimit-reset': String(Date.parse('2026-12-01T01:00:00Z') / 1000),
    'x-ratelimit-resource': resource,
  };
  return vi.fn<Fetch>(async () => new Response(JSON.stringify(body), { headers }));
}

describe('forge quota', () => {
  it('reads the rate limit headers of every answer, normalized', async () => {
    const quotas: QuotaStore = new Map();
    const forge = githubForge({ repo, token: 't', fetch: answering(120), quotas, now });
    expect(forge.quota?.()).toBeUndefined();
    await forge.defaultBranch();
    expect(forge.quota?.()).toEqual({
      key: 'github:user:token',
      limit: 5000,
      remaining: 120,
      resetAt: '2026-12-01T01:00:00.000Z',
      observedAt: '2026-12-01T00:00:00.000Z',
    });
  });

  it('is shared by forges opened with the same credential', async () => {
    const quotas: QuotaStore = new Map();
    const one = githubForge({ repo, token: 't', identity, fetch: answering(40), quotas, now });
    const other = { owner: 'o', name: 'other' };
    const two = githubForge({
      repo: other,
      token: 't',
      identity,
      fetch: answering(9),
      quotas,
      now,
    });
    await one.defaultBranch();
    await two.defaultBranch();
    expect(one.quota?.()?.remaining).toBe(9);
    expect(one.quota?.()?.key).toBe('github:app:tolva:7');
  });

  it('reports the tightest resource, GraphQL included', async () => {
    const quotas: QuotaStore = new Map();
    const rateLimit = { limit: 5000, remaining: 3, resetAt: '2026-12-01T00:30:00Z' };
    const graphql = { data: { rateLimit, repository: {} } };
    const fetch = vi.fn<Fetch>(async (url, init) =>
      url.endsWith('/graphql')
        ? new Response(JSON.stringify(graphql))
        : answering(4000, 'core', [])(url, init),
    );
    const forge = githubForge({ repo, token: 't', fetch, quotas, now });
    await forge.reviewComments(1);
    expect(forge.quota?.()).toMatchObject({ remaining: 3, resetAt: '2026-12-01T00:30:00Z' });
    expect(quotaOf(quotas, 'github:user:token')?.remaining).toBe(3);
  });

  it('ignores answers without the headers', async () => {
    const quotas: QuotaStore = new Map();
    const fetch = vi.fn<Fetch>(async () => new Response(JSON.stringify({ default_branch: 'm' })));
    const forge = githubForge({ repo, token: 't', fetch, quotas, now });
    await forge.defaultBranch();
    expect(forge.quota?.()).toBeUndefined();
  });
});
