import type { CiEnv, CiEvent, FileSystem } from '@tolva/core';

export const configPath = 'bitbucket-pipelines.yml';

export async function detect(fs: FileSystem): Promise<boolean> {
  return (await fs.read(configPath)) !== undefined;
}

/** The pull request of a pull request pipeline, from `BITBUCKET_PR_ID`. */
export async function event(env: CiEnv): Promise<CiEvent | undefined> {
  if (!env.BITBUCKET_BUILD_NUMBER) return undefined;
  const pull = Number(env.BITBUCKET_PR_ID);
  return Number.isInteger(pull) && pull > 0 ? { pull } : {};
}
