import type { ChangeCursor, ChangeTrigger, Forge } from '@tolva/forge';
import { messageOf } from './sweep.ts';

/** Event triggers between sweeps: each repository's forge asked cheaply what changed. */
export interface Watch {
  /** The clones the last sweep read; only these are polled. */
  track(repos: readonly { slug: string; path: string }[]): void;
  /**
   * The repositories with triggers since the last poll, each with its triggers: the ones received
   * meanwhile, and with `ask` (the default) what each forge says changed.
   */
  poll(ask?: boolean): Promise<Map<string, ChangeTrigger[]>>;
  /** Keeps triggers a webhook delivered for the next poll; false for a repository not tracked. */
  receive(slug: string, triggers: readonly ChangeTrigger[]): boolean;
  /** The comments seen in the last week, for `waiting: person`. */
  comments(slug: string): readonly ChangeTrigger[];
}

export interface WatchDependencies {
  forgeFor(path: string): Promise<Forge>;
  log(event: Record<string, unknown>): void;
  /** Ends the loop's wait once a webhook delivered triggers. */
  wake?: () => void;
  now?: () => Date;
}

const keptMs = 7 * 86_400_000;

/** A watch that keeps each repository's cursor, received triggers, and recent comments in memory. */
export function createWatch(deps: WatchDependencies): Watch {
  const paths = new Map<string, string>();
  const cursors = new Map<string, ChangeCursor>();
  const seen = new Map<string, ChangeTrigger[]>();
  const received = new Map<string, ChangeTrigger[]>();
  const now = deps.now ?? (() => new Date());
  const keep = (slug: string, triggers: readonly ChangeTrigger[]) =>
    seen.set(slug, recent([...(seen.get(slug) ?? []), ...comments(triggers)], now()));
  const pollOne = async (slug: string, path: string): Promise<[string, ChangeTrigger[]]> => {
    const forge = await deps.forgeFor(path);
    if (!forge.changes) return [slug, []];
    const { cursor, triggers } = await forge.changes(cursors.get(slug));
    cursors.set(slug, cursor);
    keep(slug, triggers);
    return [slug, triggers];
  };
  const asked = (ask: boolean) =>
    Promise.all(
      (ask ? [...paths] : []).map(([slug, path]) =>
        pollOne(slug, path).catch((error: unknown) => {
          deps.log({ event: 'error', repo: slug, message: messageOf(error) });
          return [slug, []] as [string, ChangeTrigger[]];
        }),
      ),
    );
  return {
    track: (repos) => repos.forEach(({ slug, path }) => paths.set(slug, path)),
    poll: async (ask = true) => {
      const pending = [...received];
      received.clear();
      return merged([...pending, ...(await asked(ask))]);
    },
    receive: (slug, triggers) => {
      if (!paths.has(slug)) return false;
      received.set(slug, [...(received.get(slug) ?? []), ...triggers]);
      keep(slug, triggers);
      deps.wake?.();
      return true;
    },
    comments: (slug) => seen.get(slug) ?? [],
  };
}

function merged(entries: [string, ChangeTrigger[]][]): Map<string, ChangeTrigger[]> {
  return entries
    .filter(([, triggers]) => triggers.length > 0)
    .reduce(
      (all, [slug, triggers]) => all.set(slug, [...(all.get(slug) ?? []), ...triggers]),
      new Map<string, ChangeTrigger[]>(),
    );
}

function comments(triggers: readonly ChangeTrigger[]): ChangeTrigger[] {
  return triggers.filter((trigger) => trigger.kind === 'comment');
}

function recent(triggers: ChangeTrigger[], now: Date): ChangeTrigger[] {
  const cutoff = new Date(now.getTime() - keptMs).toISOString();
  return triggers.filter((trigger) => trigger.kind !== 'comment' || trigger.at >= cutoff);
}
