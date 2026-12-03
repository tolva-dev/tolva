import type { Ecosystem } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { signalsOf } from '@tolva/core/testing';
import { runtime } from './index.ts';

const deno: Ecosystem = {
  id: 'deno',
  runtimes: [
    {
      id: 'deno',
      files: [{ path: '.dvmrc' }, { path: 'deno.cfg', read: (text) => text.split('=')[1] }],
      setupKey: 'deno-version:',
      images: ['denoland/deno'],
      tools: ['deno'],
      lineOf: (v: string) => (/^\d/.test(v) ? v.split('.')[0] : undefined),
      endOfLife: { '1': '2025-10-09' },
    },
  ],
};

/** Where a CI service and a container format pin runtimes. */
const configs: Ecosystem = {
  id: 'configs',
  runtimeConfigs: ['.github/workflows/*.yml', 'Dockerfile'],
};

const found = async (files: Record<string, string>, ecosystems = [deno, configs]) =>
  (await signalsOf(runtime, files, {}, ecosystems)).map((s) => [
    s.location?.path,
    s.location?.startLine,
    s.value.runtime,
    s.value.version,
  ]);

describe('runtime module', () => {
  it('reads the runtimes the ecosystems declare from version files, CI, and images', async () => {
    const files = {
      '.dvmrc': '1.46.3\n',
      'deno.cfg': 'version=1.40.0',
      '.tool-versions': 'deno 1.2.0\n',
      '.github/workflows/ci.yml': 'steps:\n  - with:\n      deno-version: [1.x, 2.1]\n',
      Dockerfile: 'FROM denoland/deno:1.45.0\nFROM mydenoland/deno:1.0\n',
    };
    expect(await found(files)).toEqual([
      ['.dvmrc', 1, 'deno', '1.46.3'],
      ['.github/workflows/ci.yml', 3, 'deno', '1'],
      ['.tool-versions', 1, 'deno', '1.2.0'],
      ['deno.cfg', 1, 'deno', '1.40.0'],
      ['Dockerfile', 1, 'deno', '1.45.0'],
    ]);
  });

  it('ignores aliases, lines without an end of life, and runtimes no ecosystem declares', async () => {
    expect(await found({ '.dvmrc': 'lts\n', 'deno.cfg': 'version=2.0.0' })).toEqual([]);
    expect(await found({ '.dvmrc': '1.46.3\n' }, [])).toEqual([]);
  });
});
