import type { RunProcess } from '@tolva/agents';
import type { Launch } from './launch.ts';

type Resolve = () => Promise<Launch | string>;

const byRunner = new WeakMap<RunProcess, Map<string, Promise<Launch | string>>>();

/**
 * Launches resolved by any tool source with the same process runner, so a tool's `--version`
 * probes run once per process rather than once per tree. Only launches that resolved are kept:
 * a tool missing now may be installed before a long-running process asks again. The environment
 * and the fetch choice are part of each key, since they decide what resolves.
 */
export function sharedLaunches(run: RunProcess, env: Record<string, string>, fetch: boolean) {
  const launches = byRunner.get(run) ?? new Map<string, Promise<Launch | string>>();
  byRunner.set(run, launches);
  const scope = JSON.stringify([env, fetch]);
  return (key: string, resolve: Resolve): Promise<Launch | string> => {
    const at = `${scope}${key}`;
    const known = launches.get(at);
    if (known) return known;
    const resolved = resolve();
    launches.set(at, resolved);
    void resolved.then(
      (launch) => typeof launch === 'string' && launches.delete(at),
      () => launches.delete(at),
    );
    return resolved;
  };
}
