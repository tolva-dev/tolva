import type { CheckReport } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';
import { cachedBaseReport } from './base-cache.ts';
import type { MeasureOptions } from './measure.ts';

const report: CheckReport = { aspects: [], modules: [] };
const context = { env: {}, config: {}, values: {} } as unknown as CommandContext;
const options = {
  modules: [],
  context,
  history: new Map(),
  weights: {},
} as unknown as MeasureOptions;

describe('cachedBaseReport', () => {
  it('measures a base once for every check with the same inputs', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': 'a' });
    const measure = vi.fn(async () => report);
    const where = { root, revision: 'main' };
    expect(await cachedBaseReport(where, options, measure)).toBe(report);
    expect(await cachedBaseReport(where, options, measure)).toBe(report);
    expect(measure).toHaveBeenCalledTimes(1);
  });

  it('measures again for other weights, other inputs, or once the entry expired', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': 'a' });
    const measure = vi.fn(async () => report);
    const where = { root, revision: 'main' };
    await cachedBaseReport(where, options, measure);
    await cachedBaseReport(where, { ...options, weights: { security: 'high' } }, measure);
    await cachedBaseReport({ ...where, inputs: { bench: [] } }, options, measure);
    await cachedBaseReport(where, options, measure, Date.now() + 11 * 60_000);
    expect(measure).toHaveBeenCalledTimes(4);
  });

  it('measures every time when the base tree cannot be named', async () => {
    const root = await temporaryDirectory('tolva-not-git-');
    const measure = vi.fn(async () => report);
    await cachedBaseReport({ root, revision: 'main' }, options, measure);
    await cachedBaseReport({ root, revision: 'main' }, options, measure);
    expect(measure).toHaveBeenCalledTimes(2);
  });
});
