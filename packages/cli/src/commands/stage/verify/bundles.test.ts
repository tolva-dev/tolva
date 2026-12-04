import type { ForgeView } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { actionsApi, actionsWorkflow } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';
import { changeBundles } from './bundles.ts';

const manifest = (commit: string) =>
  JSON.stringify({
    ...{ version: 1, tolva: '0', commit, tree: 't', dirty: false },
    ...{ producers: [], artifacts: [] },
  });

/** A repository on GitHub Actions whose base CI uploaded `recorded` as its tolva-measure bundle. */
async function context(recorded: Record<string, string> | undefined, bundle = true) {
  const { root } = await repositoryWithRemote({ 'a.txt': '', ...actionsWorkflow });
  const dir = await temporaryDirectory('tolva-bundle-');
  await writeFiles(dir, { 'tolva-measure.json': manifest('head') });
  const ctx = {
    cwd: root,
    env: {},
    config: { repo: undefined, owner: undefined, issues: [] },
    values: bundle ? { bundle: dir } : {},
  } as unknown as CommandContext;
  const api = actionsApi(recorded ? { 'tolva-measure': recorded } : {});
  return { ctx, forge: { api } as unknown as ForgeView };
}

async function trust(recorded: Record<string, string> | undefined) {
  const { ctx, forge } = await context(recorded);
  const bundles = await changeBundles(ctx, forge, 'base');
  return {
    head: bundles.headBundle?.trusted,
    base: (await bundles.baseBundle?.bundle)?.manifest.commit,
  };
}

describe('changeBundles', () => {
  it('has no bundles without --bundle, and says so', async () => {
    const { ctx, forge } = await context(undefined, false);
    expect(await changeBundles(ctx, forge, 'base')).toEqual({
      baseline: { source: 'none', reason: 'no-bundle-option', waited: 0 },
    });
  });

  it.each<[string, Record<string, string> | undefined, { head: boolean; base?: string }]>([
    [
      'trusts the head when the base CI recorded its bundle',
      { 'tolva-measure.json': manifest('base') },
      { head: true, base: 'base' },
    ],
    ['distrusts the head when the base CI recorded no bundle', undefined, { head: false }],
    [
      'ignores a recorded bundle of another commit',
      { 'tolva-measure.json': manifest('older') },
      { head: false },
    ],
    ['ignores a recorded artifact without a manifest', { 'other.txt': '' }, { head: false }],
  ])('%s', async (_name, recorded, expected) => {
    expect(await trust(recorded)).toEqual({ base: undefined, ...expected });
  });
});
