import { workSubjectText, type WorkItem } from '@tolva/core';
import { SubjectBusy, type Release } from '../../../runtime/locks/subject.ts';
import { commandArgs } from './args.ts';
import type { PassDependencies } from './pass.ts';
import { commands, type Swept } from './propose.ts';
import { measureFirst, measures } from './measure-first.ts';
import { messageOf } from './sweep.ts';

/**
 * Runs an item's command in the repository's clone and logs it; never rejects. The item holds its
 * subject's lock meanwhile, so a person's command on the same subject waits its turn; an item whose
 * subject another process holds is left for a later pass.
 */
export async function runItem(
  item: WorkItem,
  repo: Pick<Swept, 'path' | 'recordRuntime' | 'base'>,
  deps: PassDependencies,
): Promise<void> {
  const pull = item.subject.kind === 'pull' ? { pull: item.subject.number } : {};
  const release = await hold(item, deps).catch((error: unknown) => {
    const event = error instanceof SubjectBusy ? 'busy' : 'error';
    deps.log({ event, repo: item.repo, ...pull, message: messageOf(error) });
  });
  if (!release) return;
  try {
    await runCommand(item, repo, deps);
  } finally {
    await release();
  }
}

async function hold(item: WorkItem, deps: PassDependencies): Promise<Release> {
  const key = workSubjectText(item.repo, item.subject);
  return deps.holdSubject ? deps.holdSubject(key) : async () => undefined;
}

async function runCommand(
  item: WorkItem,
  repo: Pick<Swept, 'path' | 'recordRuntime' | 'base'>,
  deps: PassDependencies,
): Promise<void> {
  const command = commands[item.kind] ?? item.kind;
  const pull = item.subject.kind === 'pull' ? { pull: item.subject.number } : {};
  const options = { dryRun: deps.dryRun, recordRuntime: repo.recordRuntime };
  const bundle = measures(item) ? await measureFirst(item, repo.path, deps) : [];
  const args = [...commandArgs(item, options), ...bundle];
  try {
    const { output, ...ran } = await deps.runCommand([command, ...args], repo.path);
    deps.settled?.keep(item, repo.base, ran.code);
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
