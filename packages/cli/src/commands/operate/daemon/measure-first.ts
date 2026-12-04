import { join } from 'node:path';
import type { WorkItem, WorkKind } from '@tolva/core';
import type { PassDependencies } from './pass.ts';
import { messageOf } from './sweep.ts';

/** Kinds whose command measures the clone's HEAD: they read the bundle `quality:measure` writes. */
const measuring: ReadonlySet<WorkKind> = new Set(['record']);

export function measures(item: WorkItem): boolean {
  return measuring.has(item.kind);
}

/**
 * For a measuring item, runs `quality:measure` in the clone into its git directory and returns
 * `--bundle <dir>`; nothing when it fails, so the command measures by itself as before.
 */
export async function measureFirst(
  item: WorkItem,
  path: string,
  deps: Pick<PassDependencies, 'runCommand' | 'log'>,
): Promise<string[]> {
  const out = join(path, '.git', 'tolva-measure');
  const args = ['--json', '--out', out];
  try {
    const { output, ...ran } = await deps.runCommand(['quality:measure', ...args], path);
    deps.log({ event: 'command', repo: item.repo, command: 'quality:measure', args, ...ran });
    return ran.code === 0 && output ? ['--bundle', out] : [];
  } catch (error) {
    deps.log({ event: 'error', repo: item.repo, message: messageOf(error) });
    return [];
  }
}
