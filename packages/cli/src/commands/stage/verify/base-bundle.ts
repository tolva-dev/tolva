import type { Bundle } from '../../../runtime/measure/bundle.ts';

/**
 * Where the base's artifact indicators (tests, coverage, SARIF, the SBOM) came from: the bundle its
 * CI recorded, found at once or after waiting for its run, or none, so they are unmeasured.
 */
export type Baseline =
  | { source: 'bundle'; waited: number }
  | { source: 'none'; reason: 'no-bundle-option' | 'not-recorded' | 'timed-out'; waited: number };

export interface BaseRun {
  /** The bundle the base's CI recorded, when it has uploaded one. */
  find(): Promise<Bundle | undefined>;
  /** Whether a CI run of the base has not finished, so its bundle may still come. */
  running(): Promise<boolean>;
}

export interface Clock {
  now(): number;
  sleep(ms: number): Promise<void>;
}

const pollSeconds = 15;

const systemClock: Clock = {
  now: () => Date.now(),
  sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};

/**
 * The base's recorded bundle, waiting up to `wait` seconds while its CI run is unfinished: a pull
 * request verified right after a merge would otherwise judge against an unmeasured base.
 */
export async function awaitedBundle(run: BaseRun, wait: number, clock: Clock = systemClock) {
  const start = clock.now();
  const deadline = start + wait * 1000;
  const waited = () => Math.round((clock.now() - start) / 1000);
  const attempt = async (): Promise<{ bundle?: Bundle; baseline: Baseline }> => {
    const running = await run.running();
    const bundle = await run.find();
    if (bundle) return { bundle, baseline: { source: 'bundle', waited: waited() } };
    if (!running) return { baseline: { source: 'none', reason: 'not-recorded', waited: waited() } };
    if (clock.now() >= deadline)
      return { baseline: { source: 'none', reason: 'timed-out', waited: waited() } };
    await clock.sleep(Math.min(pollSeconds * 1000, deadline - clock.now()));
    return attempt();
  };
  return attempt();
}
