import type { WorkItem } from '@tolva/core';
import { commandArgs } from './args.ts';
import type { PassDependencies } from './pass.ts';
import { commands, type Swept } from './propose.ts';
import { messageOf } from './sweep.ts';

/** Runs an item's command in the repository's clone and logs it; never rejects. */
export async function runItem(
  item: WorkItem,
  repo: Pick<Swept, 'path' | 'recordRuntime'>,
  deps: PassDependencies,
): Promise<void> {
  const command = commands[item.kind] ?? item.kind;
  const pull = item.subject.kind === 'pull' ? { pull: item.subject.number } : {};
  const args = commandArgs(item, { dryRun: deps.dryRun, recordRuntime: repo.recordRuntime });
  try {
    const { output, ...ran } = await deps.runCommand([command, ...args], repo.path);
    deps.log({
      event: 'command',
      repo: item.repo,
      ...pull,
      command,
      args,
      ...ran,
      envelope: parse(output),
    });
  } catch (error) {
    deps.log({ event: 'error', repo: item.repo, ...pull, message: messageOf(error) });
  }
}

function parse(output: string): unknown {
  try {
    return JSON.parse(output);
  } catch {
    return output;
  }
}
