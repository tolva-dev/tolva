import { slugOf } from '@tolva/forge';
import { writeEffect } from '@tolva/core';
import type { Outcome } from './index.ts';
import type { Release } from './propose.ts';
import { pendingRelease, publishWrite, type PendingRelease } from './publish.ts';

/**
 * Tags a merged candidate and publishes its forge release through the writer; undefined when no
 * merged candidate waits. Publishing packages stays with the repository's CI on the tag.
 */
export async function publish(run: Release): Promise<Outcome | undefined> {
  const { ctx, forge } = run;
  const pending = await pendingRelease(ctx.cwd, forge, run);
  if (!pending) return undefined;
  if (ctx.dryRun)
    return [planned(pending), [{ kind: 'release', target: pending.tag, applied: false }]];
  const records = await run.writer.write([await publishWrite(ctx.cwd, pending, run.changelog)]);
  const [record] = records;
  const effects = records.map(writeEffect);
  if (record?.outcome !== 'applied') {
    const outcome = record?.outcome === 'held' ? 'held' : 'stale';
    return [{ outcome, detail: record?.reason ?? `${pending.tag} was not released` }, effects];
  }
  recordPublished(run, pending, record.ref);
  const detail = `released ${pending.tag} from #${pending.number}`;
  return [
    {
      outcome: 'published',
      detail,
      version: pending.version,
      ...(record.ref && { url: record.ref }),
    },
    effects,
  ];
}

function recordPublished(
  { ctx, forge }: Release,
  pending: PendingRelease,
  url: string | undefined,
) {
  ctx.events.record({
    ...{ repo: slugOf(forge.repo), subject: { kind: 'pull', number: pending.number } },
    version: pending.commit,
    kind: 'release/published',
    payload: {
      version: pending.version,
      tag: pending.tag,
      commit: pending.commit,
      ...(url && { url }),
    },
  });
}

function planned(pending: PendingRelease) {
  return {
    outcome: 'planned' as const,
    detail: `would tag ${pending.tag} and publish its release`,
    version: pending.version,
  };
}
