import { recordedTools } from '@tolva/plugin/testing';
import { describe, expect, it } from 'vitest';
import { alpine, uv } from './registry.fixtures.ts';
import { registryUpstream } from './updates.ts';

const update = (name: string, from: string, to: string) => ({
  ecosystem: 'docker',
  name,
  from,
  to,
  path: 'Dockerfile',
});

describe('registryUpstream', () => {
  it('compares two Docker Hub images by their linux/amd64 manifests and configs', async () => {
    const tools = recordedTools(alpine);
    const facts = await registryUpstream(update('alpine', '3.20.2', '3.20.3'), tools);
    expect(facts.notes).toEqual([
      'created 2024-09-06T12:05:36Z',
      'layers 1 → 1, compressed size 3.5 MiB → 3.5 MiB (+0.0 MiB)',
      'platforms dropped: linux/386',
      'source: https://github.com/alpinelinux/docker-alpine.git#7d63673353bd39d92ba42f6effcc199aeebd45ee:x86_64',
    ]);
    expect(facts.diff.split('\n')).toEqual(
      expect.arrayContaining([
        '-created: 2024-07-22T22:26:43.778747613Z',
        '+created: 2024-09-06T12:05:36Z',
        '-platforms: linux/amd64, linux/arm64/v8, linux/386',
        '+platforms: linux/amd64, linux/arm64/v8',
        '+label org.opencontainers.image.version: 3.20.3',
        ' layers: 1 (3.5 MiB)',
      ]),
    );
    expect(facts.findings).toEqual([]);
    expect(tools.urls.filter((url) => url.includes('/blobs/'))).toHaveLength(2);
  });

  it('takes the ghcr.io token and fetches a digest-pinned version by digest', async () => {
    const tools = recordedTools(uv);
    const facts = await registryUpstream(
      update('ghcr.io/astral-sh/uv', '0.5.0@sha256:3c43ad02', '0.5.1'),
      tools,
    );
    expect(facts.notes).toEqual([
      'created 2024-11-08T23:27:38.53160616Z',
      'layers 2 → 2, compressed size 13.3 MiB → 13.3 MiB (+0.0 MiB)',
      'source: https://github.com/astral-sh/uv',
    ]);
    expect(facts.diff.split('\n')).toEqual(
      expect.arrayContaining([
        'diff --git a/image config (linux/amd64) b/image config (linux/amd64)',
        '-user: (root)',
        '+user: uv',
        '+label org.opencontainers.image.version: 0.5.1',
      ]),
    );
  });

  it('reports a failed lookup in place of the diff', async () => {
    const facts = await registryUpstream(update('quay.io/org/app', '1', '2'), recordedTools({}));
    expect(facts).toEqual({
      diff: 'quay.io lookup failed: GET https://quay.io/v2/org/app/manifests/1: 404',
      notes: [],
      findings: [],
    });
  });
});
