import { describe, expect, it, vi } from 'vitest';
import { prepareTempRoot } from './startup.ts';
import { tempDir } from './temp.ts';

const calls = vi.hoisted(() => [] as string[]);
const agents = vi.hoisted(() => ({ useTempDirs: vi.fn(() => void calls.push('agents')) }));
const temp = vi.hoisted(() => ({
  tempDir: vi.fn(),
  installCleanup: vi.fn(() => void calls.push('cleanup')),
}));
const sweep = vi.hoisted(() => ({ sweepTempBase: vi.fn(async () => void calls.push('sweep')) }));

vi.mock('@tolva/agents', () => agents);
vi.mock('./temp.ts', () => temp);
vi.mock('./temp-sweep.ts', () => sweep);

describe('prepareTempRoot', () => {
  it('points the agents at the run directory, cleans it on exit, then sweeps crashed runs', async () => {
    calls.length = 0;
    await prepareTempRoot();
    expect(agents.useTempDirs).toHaveBeenCalledWith(tempDir);
    expect(calls).toEqual(['agents', 'cleanup', 'sweep']);
  });

  it('starts even when the sweep fails', async () => {
    sweep.sweepTempBase.mockRejectedValueOnce(new Error('EACCES'));
    await expect(prepareTempRoot()).resolves.toBeUndefined();
  });
});
