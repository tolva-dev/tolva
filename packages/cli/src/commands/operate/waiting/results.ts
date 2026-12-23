import type { RunEvent } from '@tolva/core';
import { z } from 'zod';

const schemas = {
  land: z.object({
    head: z.string(),
    step: z.object({ state: z.string(), reason: z.string() }),
    origin: z.string().optional(),
    labels: z.array(z.string()).optional(),
  }),
  review: z.object({ head: z.string(), verdict: z.string(), reason: z.string().optional() }),
  revise: z.object({ head: z.string(), repair: z.string(), reason: z.string() }),
};

type Stage = keyof typeof schemas;
type Results = { [S in Stage]?: z.infer<(typeof schemas)[S]> };

/** What the newest `stage:land`, `stage:review`, and `stage:revise` runs on one pull request said. */
export interface PullResults extends Results {
  repo: string;
  number: number;
  /** When a run first saw each head. */
  firstSeen: ReadonlyMap<string, string>;
}

interface Seen {
  key: string;
  repo: string;
  number: number;
  stage: Stage;
  at: string;
  result: { head: string };
}

const stages: readonly Stage[] = ['land', 'review', 'revise'];

/** The results per pull request from `command/run` events, newest first as the run log lists them. */
export function pullResults(events: readonly RunEvent[]): PullResults[] {
  const groups = Map.groupBy(events.flatMap(seenIn), (seen) => seen.key);
  return [...groups.values()].map((own) => {
    const [{ repo, number }] = own as [Seen];
    const newest = stages.flatMap((stage) => {
      const result = own.find((seen) => seen.stage === stage)?.result;
      return result ? [[stage, result] as const] : [];
    });
    return { repo, number, ...Object.fromEntries(newest), firstSeen: firstSeen(own) };
  });
}

function seenIn(event: RunEvent): Seen[] {
  const { number } = event.subject;
  if (event.kind !== 'command/run' || event.subject.kind !== 'pull' || !number) return [];
  const stage = event.payload.command.replace(/^stage:/, '') as Stage;
  const schema = stages.includes(stage) ? schemas[stage] : undefined;
  const parsed = schema?.safeParse((event.payload.envelope as { result?: unknown } | null)?.result);
  if (!parsed?.success || !parsed.data.head) return [];
  const { repo, at } = event;
  return [{ key: `${repo}#${number}`, repo, number, stage, at, result: parsed.data }];
}

function firstSeen(seen: readonly Seen[]): Map<string, string> {
  return seen.reduce((first, { result, at }) => {
    const known = first.get(result.head);
    return known === undefined || at < known ? first.set(result.head, at) : first;
  }, new Map<string, string>());
}
