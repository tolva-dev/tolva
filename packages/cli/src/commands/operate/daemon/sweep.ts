import type { SchedulerPolicy } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { RepoLimits } from './admission.ts';
import type { Swept } from './propose.ts';

export interface SweptRepository extends Swept {
  policy: SchedulerPolicy;
  limits: RepoLimits;
}

export interface SweepDependencies {
  repositories: string[];
  jobs: number;
  clone(slug: string): Promise<string>;
  forgeFor(path: string): Promise<Forge>;
  /** The repository's `scheduler` policy, read from the default branch in its clone. */
  readPolicy(path: string): Promise<SchedulerPolicy>;
  /** The repository's own budgets and write limits, read the same way; none without it. */
  readLimits?(path: string): Promise<RepoLimits>;
  log(event: Record<string, unknown>): void;
  stopping(): boolean;
}

/**
 * Reads every repository once: refreshes its clone, lists its open non-draft pull requests, and
 * reads its scheduler policy, `jobs` repositories at a time. A repository that fails is logged and
 * left out of this pass.
 */
export async function sweep(deps: SweepDependencies): Promise<SweptRepository[]> {
  const queue = [...deps.repositories];
  const swept: SweptRepository[] = [];
  const worker = async (): Promise<void> => {
    const slug = queue.shift();
    if (slug === undefined || deps.stopping()) return;
    await sweepOne(slug, deps)
      .then((each) => swept.push(each))
      .catch((error: unknown) =>
        deps.log({ event: 'error', repo: slug, message: messageOf(error) }),
      );
    return worker();
  };
  await Promise.all(Array.from({ length: Math.max(1, deps.jobs) }, worker));
  return deps.repositories.flatMap((slug) => swept.filter((each) => each.slug === slug));
}

async function sweepOne(slug: string, deps: SweepDependencies): Promise<SweptRepository> {
  const path = await deps.clone(slug);
  const open = await (await deps.forgeFor(path)).openPullRequests();
  const pulls = open.filter((pull) => !pull.draft);
  const policy = await deps.readPolicy(path);
  const limits = (await deps.readLimits?.(path)) ?? {};
  deps.log({ event: 'pass', repo: slug, pulls: pulls.map((pull) => pull.number) });
  return { slug, path, pulls, policy, limits };
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
