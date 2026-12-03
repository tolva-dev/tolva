import { resolve } from 'node:path';
import type { ArtifactSource, FileSystem } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { artifactsFrom } from '../../../runtime/forge/artifacts.ts';
import { ciArtifacts } from '../../../runtime/forge/ci-artifacts.ts';
import { originForge } from '../../../runtime/forge/forge.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { gitFileSystem } from '../../../runtime/git/git-filesystem.ts';
import { git } from '../../../runtime/git/git.ts';
import { gitTree } from '../../../runtime/git/tree.ts';
import type { ReportSources } from './collect.ts';

/** What `tolva measure` measures: `--rev`, or the working tree at HEAD. */
export interface MeasuredRevision {
  rev?: string;
  commit: string;
  tree: string;
  dirty: boolean;
  fs: FileSystem;
  /** Whether the commit is HEAD's, so reports the job left in the checkout belong to it. */
  atHead: boolean;
}

export async function measuredRevision(context: CommandContext): Promise<MeasuredRevision> {
  const rev = typeof context.values.rev === 'string' ? context.values.rev : undefined;
  const root = context.cwd;
  const commit = (await git(root, ['rev-parse', '--verify', `${rev ?? 'HEAD'}^{commit}`])).trim();
  const tree = await gitTree(root, rev).hash();
  const committed = (await git(root, ['rev-parse', `${commit}^{tree}`])).trim();
  const fs = rev ? await gitFileSystem(root, commit) : nodeFileSystem(root);
  const head = (await git(root, ['rev-parse', 'HEAD'])).trim();
  const atHead = { atHead: commit === head };
  return { ...(rev && { rev: commit }), commit, tree, dirty: tree !== committed, fs, ...atHead };
}

/** `--out`, or `tolva-measure` in the git directory, where it never dirties the working tree. */
export async function bundleDir(context: CommandContext): Promise<string> {
  const out = context.values.out;
  if (typeof out === 'string') return resolve(context.cwd, out);
  const path = (await git(context.cwd, ['rev-parse', '--git-path', 'tolva-measure'])).trim();
  return resolve(context.cwd, path);
}

/**
 * Where repository-side reports come from: `--artifacts`, the checkout when measuring HEAD, and the commit's CI artifacts unless this is the CI job producing them (`--ci`).
 */
export async function reportSources(
  context: CommandContext,
  revision: MeasuredRevision,
): Promise<ReportSources> {
  const given = typeof context.values.artifacts === 'string';
  let ci: Promise<ArtifactSource> | undefined;
  return {
    ...(given && { given: artifactsFrom(context.cwd, context.values.artifacts) }),
    ...(revision.atHead && { checkout: context.cwd }),
    ...(context.values.ci !== true && {
      ci: () => (ci ??= commitArtifacts(context, revision.commit)),
    }),
  };
}

async function commitArtifacts(context: CommandContext, commit: string) {
  const forge = await originForge(context.cwd, context.env).catch(() => undefined);
  return ciArtifacts(context, forge, commit);
}
