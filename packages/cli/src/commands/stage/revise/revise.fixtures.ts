import type { Agent } from '@tolva/agents';
import type { RunEvent } from '@tolva/core';
import type { FailedLog } from '@tolva/runtime/forge/ci-logs.ts';
import { vi } from 'vitest';
import { fakeForge, pullDetails } from '@tolva/runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '@tolva/runtime/git/git.fixtures.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { reviseCommand } from './index.ts';

export const branch = 'tolva/improve/x';
export const settings = [
  'revise:',
  '  fix: ["sed -i s/bad/good/ a.txt"]',
  '  lockfile: "echo regenerated > pnpm-lock.yaml"',
].join('\n');

/** A repository whose base holds the policy, with the change's branch pushed and main maybe moved. */
export async function repository(
  base: Record<string, string>,
  change: Record<string, string>,
  onMain?: Record<string, string>,
  config = settings,
) {
  const repo = await repositoryWithRemote({ '.tolva/config.yml': config, ...base });
  repo.git('switch', '-q', '-c', branch);
  await writeFiles(repo.root, change);
  repo.git('commit', '-qam', 'change');
  repo.git('push', '-q', 'origin', branch);
  const head = repo.git('rev-parse', 'HEAD');
  repo.git('switch', '-q', 'main');
  if (onMain) {
    await writeFiles(repo.root, onMain);
    repo.git('add', '.');
    repo.git('commit', '-qm', 'main moved');
    repo.git('push', '-q', 'origin', 'main');
  }
  return { ...repo, head };
}

export async function revise(
  root: string,
  head: string,
  pull: Parameters<typeof pullDetails>[0],
  options: {
    checks?: unknown[];
    comments?: string[];
    argv?: string[];
    agent?: Agent;
    logs?: FailedLog[];
  } = {},
) {
  const forge = fakeForge({
    pullRequest: vi.fn(async () =>
      pullDetails({ headSha: head, headRef: branch, author: 'tolva', ...pull }),
    ),
    checks: vi.fn(
      async () => (options.checks ?? [{ name: 'check', conclusion: 'failure' }]) as never,
    ),
    comments: vi.fn(async () => options.comments ?? []),
  });
  const events: RunEvent[] = [];
  const io = fakeIo({}, { cwd: root, events: (event) => events.push(event) });
  const code = await run(
    ['stage:revise', '5', ...(options.argv ?? [])],
    [
      reviseCommand(
        async () => forge,
        () => options.agent,
        async () => options.logs ?? [],
      ),
    ] as never,
    io,
  );
  return { code, out: io.out.join('\n'), forge, events };
}
