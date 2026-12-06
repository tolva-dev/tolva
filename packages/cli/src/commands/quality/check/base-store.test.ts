import type { CheckReport, ToolRequirement, ToolSource } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';
import { pluginsPinned, storedBaseReport, type MeasureBase } from './base-store.ts';
import type { MeasureOptions } from './measure.ts';

const tool = { name: 'toy', version: '1.0.0', launcher: 'binary', run: [] } as ToolRequirement;
const report: CheckReport = { aspects: [], modules: [{ id: 'toy', status: 'ran' }] };
const hour = 60 * 60_000;

async function setup(config: object = {}, installed = true) {
  const cache = await temporaryDirectory('tolva-base-store-');
  const context = { env: { XDG_CACHE_HOME: cache }, home: cache, config, values: {} };
  const tools: ToolSource = {
    missing: async () => (installed ? undefined : 'toy is not installed'),
    run: async () => ({ exitCode: 0, stdout: '', stderr: '', files: new Map() }),
  };
  const options = { modules: [], context, history: new Map(), weights: {}, tools };
  return { options: options as unknown as MeasureOptions, cache };
}

/** A measurement that asks whether the toy tool can run, as a module requiring it does. */
function measurer(result: CheckReport = report) {
  return vi.fn<MeasureBase>(async ({ tools }) => {
    await tools.missing(tool);
    return result;
  });
}

describe('storedBaseReport', () => {
  it('reuses the report another process stored for the same key', async () => {
    const { options } = await setup();
    const measure = measurer();
    await storedBaseReport('key', options, measure, Date.now());
    expect(await storedBaseReport('key', options, measure, Date.now())).toEqual(report);
    expect(measure).toHaveBeenCalledTimes(1);
  });

  it('measures again for another key, once an hour passed, or when a tool it asked about changed', async () => {
    const { options } = await setup();
    const measure = measurer();
    const now = Date.now();
    await storedBaseReport('key', options, measure, now);
    await storedBaseReport('other', options, measure, now);
    await storedBaseReport('key', options, measure, now + hour);
    const gone = { ...options.tools, missing: async () => 'toy is not installed' };
    await storedBaseReport('key', { ...options, tools: gone }, measure, now + hour);
    expect(measure).toHaveBeenCalledTimes(4);
  });

  it('keeps no report where a provider failed', async () => {
    const { options } = await setup();
    const failed = { id: 'toy', status: 'skipped', reason: 'toy failed: toy timed out' } as const;
    const measure = measurer({ aspects: [], modules: [failed] });
    await storedBaseReport('key', options, measure, Date.now());
    await storedBaseReport('key', options, measure, Date.now());
    expect(measure).toHaveBeenCalledTimes(2);
  });

  it('keeps no report while a plugin is loaded from outside the key', async () => {
    const { options } = await setup({ owner: { plugins: ['./mine.ts'] } });
    const measure = measurer();
    await storedBaseReport('key', options, measure, Date.now());
    await storedBaseReport('key', options, measure, Date.now());
    expect(measure).toHaveBeenCalledTimes(2);
  });
});

describe('pluginsPinned', () => {
  it.each([
    [{}, true],
    [{ repo: { plugins: ['./rules.ts'] }, repoRevision: 'abc' }, true],
    [{ repo: { plugins: ['./rules.ts'] } }, false],
    [{ repo: { plugins: ['some-package'] }, repoRevision: 'abc' }, false],
    [{ owner: { plugins: ['/home/me/plugin.js'] } }, false],
  ])('%j → %s', (config, pinned) => {
    expect(pluginsPinned({ config } as unknown as CommandContext)).toBe(pinned);
  });
});
