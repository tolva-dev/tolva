import type { CheckRunInput, Identity } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import type { Fetch } from './client.ts';
import { githubForge } from './github.ts';

const repo = { owner: 'o', name: 'r' };
const bot = { name: 'tolva-bot[bot]', email: 'b@example.com' };
const app: Identity = { kind: 'app', slug: 'tolva-bot', installationId: 7, bot };
const url = 'https://github.com/o/r/runs/1';
const run: CheckRunInput = {
  sha: 'abc',
  name: 'tolva/verify',
  conclusion: 'failure',
  title: 'tolva: fail',
  summary: 'report',
  annotations: [{ path: 'a.ts', line: 3, severity: 'high', title: 'secrets', message: 'leak' }],
};

describe('setCheckRun', () => {
  it('is offered only to an app granted check runs', () => {
    const user: Identity = { kind: 'user', source: 'GH_TOKEN' };
    const forgeOf = (identity: Identity, checkRuns: boolean) =>
      githubForge({ repo, token: 't', identity, checkRuns });
    expect(forgeOf(app, true).setCheckRun).toBeDefined();
    expect(forgeOf(app, false).setCheckRun).toBeUndefined();
    expect(forgeOf(user, true).setCheckRun).toBeUndefined();
  });

  it('creates a completed run with annotations when the app has none on the head', async () => {
    const fetch = fakeChecks([{ id: 5, app: { slug: 'other-app' } }]);
    expect(await forgeWith(fetch).setCheckRun?.(run)).toBe(url);
    const [method, path, body] = lastCall(fetch);
    expect([method, path]).toEqual(['POST', '/check-runs']);
    expect(body).toEqual({
      name: 'tolva/verify',
      head_sha: 'abc',
      status: 'completed',
      conclusion: 'failure',
      output: {
        title: 'tolva: fail',
        summary: 'report',
        annotations: [
          {
            path: 'a.ts',
            start_line: 3,
            end_line: 3,
            annotation_level: 'failure',
            message: 'leak',
            title: 'secrets',
          },
        ],
      },
    });
  });

  it('updates its own run in place and keeps a pending one in progress', async () => {
    const fetch = fakeChecks([{ id: 5, app: { slug: 'tolva-bot' }, output: {} }]);
    await forgeWith(fetch).setCheckRun?.({ ...run, conclusion: 'pending', annotations: [] });
    const [method, path, body] = lastCall(fetch);
    expect([method, path]).toEqual(['PATCH', '/check-runs/5']);
    expect(body).toMatchObject({ status: 'in_progress' });
    expect(body).not.toHaveProperty('conclusion');
  });

  it('supersedes its own run that already carries annotations', async () => {
    const own = { id: 5, app: { slug: 'tolva-bot' }, output: { annotations_count: 2 } };
    const fetch = fakeChecks([own]);
    await forgeWith(fetch).setCheckRun?.(run);
    expect(lastCall(fetch).slice(0, 2)).toEqual(['POST', '/check-runs']);
  });

  it('asks for the latest run with this name on the head', async () => {
    const fetch = fakeChecks([]);
    await forgeWith(fetch).setCheckRun?.(run);
    expect(fetch.mock.calls[0]?.[0]).toBe(
      'https://api.github.com/repos/o/r/commits/abc/check-runs?check_name=tolva%2Fverify&filter=latest&per_page=100',
    );
  });
});

function forgeWith(fetch: Fetch) {
  return githubForge({ repo, token: 't', identity: app, checkRuns: true, fetch });
}

function fakeChecks(runs: unknown[]) {
  return vi.fn<Fetch>(async (_, init) => {
    const body = init.method === 'GET' ? { check_runs: runs } : { html_url: url };
    return new Response(JSON.stringify(body), { status: 200 });
  });
}

function lastCall(fetch: ReturnType<typeof fakeChecks>): [string, string, unknown] {
  const [target, init] = fetch.mock.calls.at(-1) ?? ['', {}];
  const path = target.replace('https://api.github.com/repos/o/r', '');
  return [init.method ?? '', path, JSON.parse(String(init.body))];
}
