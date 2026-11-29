import type { CiEnv, CiProvider } from '@tolva/core';
import { builtins } from '../../../runtime/builtins/index.ts';

/** The pull request of the CI run this process is part of, from the first provider that knows it. */
export async function pullFromEvent(
  env: CiEnv,
  providers: readonly CiProvider[] = builtins.ci,
): Promise<number | undefined> {
  const events = await Promise.all(providers.map((provider) => provider.event?.(env)));
  return events.find((event) => event !== undefined)?.pull;
}

/** Hands the markdown to every CI that keeps a job summary; each writes only when it runs. */
export async function writeSummary(
  env: CiEnv,
  markdown: string,
  providers: readonly CiProvider[] = builtins.ci,
): Promise<void> {
  await Promise.all(providers.map((provider) => provider.summary?.(env, markdown)));
}
