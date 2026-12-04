import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { bundleDir, measuredRevision, reportSources } from './revision.ts';

const context = (cwd: string, values: Record<string, unknown> = {}) =>
  ({ cwd, env: {}, home: cwd, config: {}, values }) as unknown as CommandContext;

describe('bundleDir', () => {
  it.each<[string, Record<string, unknown>, string]>([
    ['--out, from the working directory', { out: 'reports/m' }, 'reports/m'],
    ['tolva-measure in the git directory', {}, '.git/tolva-measure'],
  ])('is %s', async (_, values, path) => {
    const { root } = await repositoryWithRemote({ 'a.txt': 'a\n' });
    expect(await bundleDir(context(root, values))).toBe(join(root, path));
  });
});

describe('reportSources', () => {
  it('reads the commit CI artifacts once, and none without a detected provider', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': 'a\n' });
    const revision = await measuredRevision(context(root));
    const sources = await reportSources(context(root), revision);
    expect(sources.checkout).toBe(root);
    const ci = sources.ci?.();
    expect(sources.ci?.()).toBe(ci);
    expect(await (await ci)?.get('tolva-coverage')).toBeUndefined();
  });

  it('leaves CI artifacts out on the CI job that produces them', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': 'a\n' });
    const revision = await measuredRevision(context(root));
    expect(await reportSources(context(root, { ci: true }), revision)).toEqual({ checkout: root });
  });
});
