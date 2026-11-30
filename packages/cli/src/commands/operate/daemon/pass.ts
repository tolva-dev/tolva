import { order, type WorkItem } from '@tolva/core';
import type { Admit } from './admit.ts';
import { claimsOf, defaultLimits } from './limits.ts';
import { commands, propose, type Loop } from './propose.ts';
import { runQueue } from './queue.ts';
import { messageOf, sweep, type SweepDependencies } from './sweep.ts';

export type { Loop } from './propose.ts';

export interface PassDependencies extends SweepDependencies {
  loops: Loop[];
  /** Worktrees in use at once, and repositories swept at once; forge-only items are not limited. */
  jobs: number;
  dryRun: boolean;
  /** The agent runners `pickAgents` uses, reviewer first, to limit calls per runner. */
  agentRunners: string[];
  runCommand(argv: string[], cwd: string): Promise<Ran>;
  /** Budgets and write rates; every item is admitted without it. */
  admit?: Admit;
}

export interface Ran {
  code: number;
  output: string;
  /** The run id the command's events carry. */
  run?: string;
  durationMs?: number;
}

/** One pass: sweep every repository, let the loops propose, order the items, and run them. */
export async function runPass(deps: PassDependencies): Promise<void> {
  const swept = await sweep(deps);
  const policies = Object.fromEntries(swept.map(({ slug, policy }) => [slug, policy]));
  const items = swept.flatMap((each) => propose(each, deps.loops));
  const paths = new Map(swept.map(({ slug, path }) => [slug, path]));
  const limits = new Map(swept.map(({ slug, limits }) => [slug, limits]));
  const { admit } = deps;
  await runQueue(
    order(items, policies, new Date()).map(({ item }) => item),
    {
      limits: { ...defaultLimits, worktrees: Math.max(1, deps.jobs) },
      claims: (item) => claimsOf(item, deps.agentRunners),
      run: (item) => runItem(item, paths.get(item.repo) ?? '', deps),
      stopping: deps.stopping,
      ...(admit && { admit: (item: WorkItem) => admit(item, limits.get(item.repo) ?? {}) }),
    },
  );
}

async function runItem(item: WorkItem, path: string, deps: PassDependencies): Promise<void> {
  const command = commands[item.kind] ?? item.kind;
  const pull = item.subject.kind === 'pull' ? { pull: item.subject.number } : {};
  const args = [
    ...('pull' in pull ? [String(pull.pull)] : []),
    '--json',
    ...(deps.dryRun ? ['--dry-run'] : []),
  ];
  try {
    const { output, ...ran } = await deps.runCommand([command, ...args], path);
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
