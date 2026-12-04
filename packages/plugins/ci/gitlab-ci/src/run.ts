import type { CiEnv, CiEvent, FileSystem } from '@tolva/core';

export const configPath = '.gitlab-ci.yml';

export async function detect(fs: FileSystem): Promise<boolean> {
  return (await fs.read(configPath)) !== undefined;
}

/** The merge request of a merge request pipeline, from `CI_MERGE_REQUEST_IID`. */
export async function event(env: CiEnv): Promise<CiEvent | undefined> {
  if (env.GITLAB_CI !== 'true') return undefined;
  const pull = Number(env.CI_MERGE_REQUEST_IID);
  return Number.isInteger(pull) && pull > 0 ? { pull } : {};
}
