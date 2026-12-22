import type { RunProcess } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { sharedLaunches } from './launches.ts';

const launch = { command: 'tool', prefix: [] };

function runner(): RunProcess {
  return vi.fn<RunProcess>();
}

describe('sharedLaunches', () => {
  it('resolves a tool once for every source with the same runner and environment', async () => {
    const run = runner();
    const resolve = vi.fn(async () => launch);
    await sharedLaunches(run, {}, false)('tool', resolve);
    await sharedLaunches(run, {}, false)('tool', resolve);
    expect(resolve).toHaveBeenCalledTimes(1);
  });

  it('resolves again for another environment, fetch choice, or runner', async () => {
    const run = runner();
    const resolve = vi.fn(async () => launch);
    await sharedLaunches(run, {}, false)('tool', resolve);
    await sharedLaunches(run, { PATH: '/bin' }, false)('tool', resolve);
    await sharedLaunches(run, {}, true)('tool', resolve);
    await sharedLaunches(runner(), {}, false)('tool', resolve);
    expect(resolve).toHaveBeenCalledTimes(4);
  });

  it('does not keep a tool that did not resolve, so a later install is found', async () => {
    const run = runner();
    const resolve = vi.fn(async () => 'tool 1.0.0 is not installed');
    await sharedLaunches(run, {}, false)('tool', resolve);
    await sharedLaunches(run, {}, false)('tool', resolve);
    expect(resolve).toHaveBeenCalledTimes(2);
  });
});
