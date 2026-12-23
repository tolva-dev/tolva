import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { git, gitOrUndefined } from '@tolva/runtime/git/git.ts';
import { configPath } from '../learn/config-edit.ts';
import { regeneratedConfig } from '../learn/regenerate.ts';

/**
 * Resolves a conflicted `.tolva/config.yml` whose head only added `improve.ignore` entries, as
 * Learn's pull requests do, by adding them again to the new base's config instead of merging text.
 * Returns the paths it resolved and staged.
 */
export async function regenerateConfigs(path: string, conflicted: readonly string[]) {
  if (!conflicted.includes(configPath)) return [];
  const side = (stage: number) => gitOrUndefined(path, ['show', `:${stage}:${configPath}`]);
  const [base, ours, theirs] = await Promise.all([1, 2, 3].map(side));
  if (ours === undefined || theirs === undefined) return [];
  const content = regeneratedConfig({ base, ours, theirs });
  if (content === undefined) return [];
  await writeFile(join(path, configPath), content);
  await git(path, ['add', '--', configPath]);
  return [configPath];
}
