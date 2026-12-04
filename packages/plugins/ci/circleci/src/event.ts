import type { CiEnv, CiEvent } from '@tolva/core';

/**
 * The pull request of the CircleCI job: `CIRCLE_PULL_REQUEST` (its URL), or `CIRCLE_PR_NUMBER` in a
 * build of a fork's pull request; nothing outside CircleCI.
 */
export async function event(env: CiEnv): Promise<CiEvent | undefined> {
  if (env.CIRCLECI !== 'true') return undefined;
  const pull = trailingNumber(env.CIRCLE_PULL_REQUEST) ?? trailingNumber(env.CIRCLE_PR_NUMBER);
  return pull === undefined ? {} : { pull };
}

function trailingNumber(value: string | undefined): number | undefined {
  const last = value?.trim().split('/').filter(Boolean).at(-1) ?? '';
  return /^\d+$/.test(last) ? Number(last) : undefined;
}
