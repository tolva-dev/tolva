import { parseRepoConfig } from '@tolva/runtime/config/config.ts';
import { gitOrUndefined } from '@tolva/runtime/git/git.ts';
import { defaultBranchRef, repositoryRoot } from '../../repository-root.ts';
import type { ConfigRead } from './config-tree.ts';
import type { Reader } from './read.ts';

const configPath = '.tolva/config.yml';

/** The repository config the daemon works under: the clone's default branch, not its working tree. */
export async function readRepoConfig(
  ctx: Reader,
  repo: string,
): Promise<ConfigRead & { commit?: string }> {
  const root = await repositoryRoot(ctx, repo).catch(() => undefined);
  if (!root)
    return {
      source: configPath,
      value: undefined,
      issues: [{ message: `no clone of ${repo} on this machine` }],
    };
  const ref = await defaultBranchRef(root.root);
  const commit = (
    await gitOrUndefined(root.root, ['rev-parse', '--verify', `${ref}^{commit}`])
  )?.trim();
  const source = `${configPath} at ${ref}${commit ? ` (${commit.slice(0, 12)})` : ''}`;
  const text = await gitOrUndefined(root.root, ['show', `${ref}:${configPath}`]);
  const { value, issues } = parseRepoConfig(text, source);
  return {
    source,
    value: value as Record<string, unknown> | undefined,
    issues,
    ...(commit && { commit }),
  };
}
