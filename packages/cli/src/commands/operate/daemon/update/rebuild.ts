import { matchesGlob } from 'node:path';
import type { RebuildStep } from '@tolva/runtime/config/daemon.ts';
import type { Exec } from './exec.ts';

/** Pure: the steps whose globs match a changed path, in their order. */
export function rebuildSteps(steps: readonly RebuildStep[], changed: readonly string[]) {
  return steps.filter((step) =>
    step.when.some((glob) => changed.some((path) => matchesGlob(path, glob))),
  );
}

/** Runs each step's command at the root, one after another; the first failure stops them. */
export async function runSteps(steps: readonly RebuildStep[], root: string, exec: Exec) {
  for (const step of steps) await exec('sh', ['-c', step.run], root);
}
