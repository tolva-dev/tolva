import type { WorkItem } from '@tolva/core';

export interface ArgOptions {
  dryRun: boolean;
  /** Whether the repository's record item runs the runtime checks too. */
  recordRuntime?: boolean | undefined;
}

/**
 * Pure: the arguments of an item's command: its pull request, `--json`, and its options; Build's
 * implementation is `stage:build --implement`, claim cases `feature:cases --pr <n>`.
 */
export function commandArgs(item: WorkItem, options: ArgOptions): string[] {
  return [
    ...pullArgs(item),
    '--json',
    ...(recordsRuntime(item, options) ? ['--runtime'] : []),
    ...(item.kind === 'build-implement' ? ['--implement'] : []),
    ...(options.dryRun ? ['--dry-run'] : []),
  ];
}

/** A pull request item names its pull request; `feature:cases` takes it as `--pr <n>`. */
function pullArgs(item: WorkItem): string[] {
  if (item.subject.kind !== 'pull') return [];
  const number = String(item.subject.number);
  return item.kind === 'cases' ? ['--pr', number] : [number];
}

/** Whether the item records the runtime results of the default branch it measures. */
export function recordsRuntime(item: WorkItem, options: Pick<ArgOptions, 'recordRuntime'>) {
  return item.kind === 'record' && options.recordRuntime === true;
}
