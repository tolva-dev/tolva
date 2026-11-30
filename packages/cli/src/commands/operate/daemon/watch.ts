import type { ChangeCursor, ChangeTrigger, Forge } from '@tolva/forge';
import { messageOf } from './sweep.ts';

/** Event triggers between sweeps: each repository's forge asked cheaply what changed. */
export interface Watch {
  /** The clones the last sweep read; only these are polled. */
  track(repos: readonly { slug: string; path: string }[]): void;
  /** The repositories with triggers since the last poll, each with its triggers. */
  poll(): Promise<Map<string, ChangeTrigger[]>>;
  /** The comments seen in the last week, for `waiting: person`. */
  comments(slug: string): readonly ChangeTrigger[];
}

export interface WatchDependencies {
  forgeFor(path: string): Promise<Forge>;
  log(event: Record<string, unknown>): void;
  now?: () => Date;
}

const keptMs = 7 * 86_400_000;

/** A watch that keeps each repository's cursor and recent comments in memory. */
export function createWatch(deps: WatchDependencies): Watch {
  const paths = new Map<string, string>();
  const cursors = new Map<string, ChangeCursor>();
  const seen = new Map<string, ChangeTrigger[]>();
  const now = deps.now ?? (() => new Date());
  const pollOne = async (slug: string, path: string): Promise<[string, ChangeTrigger[]]> => {
    const forge = await deps.forgeFor(path);
    if (!forge.changes) return [slug, []];
    const { cursor, triggers } = await forge.changes(cursors.get(slug));
    cursors.set(slug, cursor);
    seen.set(slug, recent([...(seen.get(slug) ?? []), ...comments(triggers)], now()));
    return [slug, triggers];
  };
  return {
    track: (repos) => repos.forEach(({ slug, path }) => paths.set(slug, path)),
    poll: async () => {
      const polled = await Promise.all(
        [...paths].map(([slug, path]) =>
          pollOne(slug, path).catch((error: unknown) => {
            deps.log({ event: 'error', repo: slug, message: messageOf(error) });
            return [slug, []] as [string, ChangeTrigger[]];
          }),
        ),
      );
      return new Map(polled.filter(([, triggers]) => triggers.length > 0));
    },
    comments: (slug) => seen.get(slug) ?? [],
  };
}

function comments(triggers: readonly ChangeTrigger[]): ChangeTrigger[] {
  return triggers.filter((trigger) => trigger.kind === 'comment');
}

function recent(triggers: ChangeTrigger[], now: Date): ChangeTrigger[] {
  const cutoff = new Date(now.getTime() - keptMs).toISOString();
  return triggers.filter((trigger) => trigger.kind !== 'comment' || trigger.at >= cutoff);
}
