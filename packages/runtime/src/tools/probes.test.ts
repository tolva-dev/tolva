import { chmod, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fileProbeCache } from './probes.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';

async function machine() {
  const [bin, cache] = [
    await temporaryDirectory('tolva-probe-bin-'),
    await temporaryDirectory('tolva-probe-cache-'),
  ];
  await writeFile(join(bin, 'tool'), '#!/bin/sh\necho tool 1.2.3\n');
  await chmod(join(bin, 'tool'), 0o755);
  const probe = {
    launch: { command: 'tool', prefix: [] },
    args: ['--version'],
    env: { PATH: bin },
  };
  return { bin, cache, probe };
}

describe('fileProbeCache', () => {
  it('probes a tool once for every process with the same executable and PATH', async () => {
    const { cache, probe } = await machine();
    const run = vi.fn(async () => 'tool 1.2.3');
    expect(await fileProbeCache(cache).output(probe, run)).toBe('tool 1.2.3');
    expect(await fileProbeCache(cache).output(probe, run)).toBe('tool 1.2.3');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('probes again once the executable changed, the arguments differ, or the entry expired', async () => {
    const { bin, cache, probe } = await machine();
    const run = vi.fn(async () => 'tool 1.2.3');
    await fileProbeCache(cache).output(probe, run);
    await fileProbeCache(cache).output({ ...probe, args: ['-V'] }, run);
    const later = () => Date.now() + 8 * 24 * 60 * 60_000;
    await fileProbeCache(cache, later).output(probe, run);
    await utimes(join(bin, 'tool'), new Date(0), new Date(0));
    await fileProbeCache(cache).output(probe, run);
    expect(run).toHaveBeenCalledTimes(4);
  });

  it('keeps no probe that did not answer, so a tool installed later is found', async () => {
    const { cache, probe } = await machine();
    const run = vi.fn(async (): Promise<string | undefined> => undefined);
    await fileProbeCache(cache).output(probe, run);
    await fileProbeCache(cache).output(probe, run);
    expect(run).toHaveBeenCalledTimes(2);
  });

  it.skipIf(process.platform === 'win32')(
    'answers nothing for a command the PATH does not have, without starting it',
    async () => {
      const { cache, probe } = await machine();
      const run = vi.fn(async () => 'never');
      const absent = { ...probe, launch: { command: 'absent', prefix: [] } };
      expect(await fileProbeCache(cache).output(absent, run)).toBeUndefined();
      expect(run).not.toHaveBeenCalled();
    },
  );
});
