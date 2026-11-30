import { describe, expect, it, vi } from 'vitest';
import { githubForge, type Fetch } from './github.ts';
import { unzip } from '@tolva/plugin';
import { zipOf } from '@tolva/plugin/testing';

const decode = (files: Map<string, Uint8Array>) =>
  Object.fromEntries(
    [...files.entries()].map(([name, data]) => [name, new TextDecoder().decode(data)]),
  );

describe('unzip', () => {
  it('reads deflated and stored entries', () => {
    expect(decode(unzip(zipOf({ 'lcov.info': 'SF:a\n', 'dir/b.txt': 'b' })))).toEqual({
      'lcov.info': 'SF:a\n',
      'dir/b.txt': 'b',
    });
    expect(decode(unzip(zipOf({ 'a.txt': 'stored' }, 0)))).toEqual({ 'a.txt': 'stored' });
  });

  it('rejects data that is not a zip archive', () => {
    expect(() => unzip(new Uint8Array(40))).toThrow('not a zip archive');
  });
});

describe('artifact', () => {
  const repo = { owner: 'o', name: 'r' };

  it('downloads the named artifact from the latest completed run of a commit', async () => {
    const fetch = vi.fn<Fetch>(async (url) => {
      const path = url.replace('https://api.github.com/repos/o/r', '');
      if (path.startsWith('/actions/runs?head_sha=abc')) {
        return Response.json({
          workflow_runs: [
            { id: 1, status: 'in_progress' },
            { id: 2, status: 'completed' },
          ],
        });
      }
      if (path === '/actions/runs/2/artifacts?per_page=100') {
        return Response.json({ artifacts: [{ id: 7, name: 'tolva-coverage', expired: false }] });
      }
      if (path === '/actions/artifacts/7/zip')
        return new Response(Buffer.from(zipOf({ 'lcov.info': 'SF:a\n' })));
      return new Response('missing', { status: 404 });
    });
    const forge = githubForge({ repo, token: 't', fetch });
    expect(Object.fromEntries((await forge.artifact('abc', 'tolva-coverage')) ?? [])).toEqual({
      'lcov.info': 'SF:a\n',
    });
    expect(await forge.artifact('abc', 'other')).toBeUndefined();
  });

  it('surfaces download failures', async () => {
    const fetch = vi.fn<Fetch>(async (url) =>
      url.includes('/actions/runs?')
        ? Response.json({ workflow_runs: [{ id: 2, status: 'completed' }] })
        : url.endsWith('/artifacts?per_page=100')
          ? Response.json({ artifacts: [{ id: 7, name: 'x', expired: false }] })
          : new Response('gone', { status: 410 }),
    );
    await expect(githubForge({ repo, token: 't', fetch }).artifact('abc', 'x')).rejects.toThrow(
      'failed: 410',
    );
  });
});
