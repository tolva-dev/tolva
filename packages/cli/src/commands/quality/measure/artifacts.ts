import { toolArtifact, type ProducerRecord } from '@tolva/core';
import { entryPath, entryText } from '../../../runtime/measure/bundle-entries.ts';
import type { RecordedRun } from '../../../runtime/measure/recording.ts';
import type { Collected } from './collect.ts';
import { ran, skipped, type Produced } from './produce.ts';
import type { BundleArtifacts } from './write.ts';

/** The bundle's artifacts: the collected reports, the producers' files, and every tool run. */
export function bundleArtifacts(
  collected: readonly Collected[],
  produced: readonly Produced[],
  runs: readonly RecordedRun[],
): BundleArtifacts {
  const reports = collected.flatMap((each) =>
    each.files ? [[each.producer.artifact.name, each.files] as const] : [],
  );
  const own = produced.flatMap((each) =>
    each.files && each.files.size > 0 ? [[each.record.artifact, each.files] as const] : [],
  );
  const tools = runs.map((run) => [entryPath(run.tool), entryText(run)] as const);
  const recorded = tools.length > 0 ? [[toolArtifact, new Map(tools)] as const] : [];
  return new Map([...reports, ...own, ...recorded]);
}

/** A repository-side producer ran when its report was found; where from is not a duration. */
export function repositoryRecords(collected: readonly Collected[]): ProducerRecord[] {
  return collected.map(({ producer, files, from }) =>
    files ? { ...ran(producer, 0), source: from } : skipped(producer, from),
  );
}
