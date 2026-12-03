import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { vi } from 'vitest';
import { matchesQuery, type EventReader, type RunEvent } from '@tolva/core';
import { fakeForge } from '../../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../../runtime/cli/run.ts';
import { builtinModules } from '../../../../runtime/builtins/index.ts';
import type { AgentPicker } from '../../../../runtime/agents.ts';
import { verifyCommand } from '../index.ts';

const ownerConfig = '/home/user/.config/tolva/config.yml';

export const optedIn = 'runtime:\n  local: true\n';

/** A real repository whose pull request 5 makes `change` on top of `base`. */
export async function pullRequest(base: Record<string, string>, change: Record<string, string>) {
  const repo = await repositoryWithRemote({ 'README.md': '', ...base });
  repo.git('switch', '-q', '-c', 'feature');
  await writeFiles(repo.root, change);
  repo.git('add', '.');
  repo.git('commit', '-qm', 'change');
  repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
  const head = repo.git('rev-parse', 'HEAD');
  repo.git('switch', '-q', 'main');
  return { ...repo, head };
}

/** No agent on this machine: a case to judge errors instead of calling a real runner. */
export const noAgents: AgentPicker = () => {
  throw new Error('agents needed; none of these is on the PATH: claude');
};

/**
 * Runs `stage:verify 5` with the given owner config: its exit code, output, and events. With a
 * `log`, the run reads earlier events from it and appends its own, as under the daemon;
 * `prepare` sets up the fake forge, such as the comments on the pull request.
 */
export async function verify(
  root: string,
  head: string,
  owner = optedIn,
  headRef = 'feature',
  agentsFor: AgentPicker = noAgents,
  log?: RunEvent[],
  prepare: (forge: ReturnType<typeof forgeFor>) => void = () => undefined,
) {
  const recordings = await mkdtemp(join(tmpdir(), 'tolva-recordings-'));
  const env = { PATH: process.env.PATH, TOLVA_RECORDINGS: recordings };
  const events: RunEvent[] = [];
  const sink = (event: RunEvent) => [events, ...(log ? [log] : [])].forEach((to) => to.push(event));
  const history: EventReader | undefined =
    log && ((query) => log.filter((event) => matchesQuery(event, query)));
  const io = fakeIo(
    { [ownerConfig]: owner },
    { cwd: root, env, events: sink, ...(history && { history }) },
  );
  const forge = forgeFor(head, headRef);
  prepare(forge);
  const command = verifyCommand(builtinModules, async () => forge, agentsFor);
  const code = await run(['verify', '5'], [command] as never, io);
  return { code, out: io.out.join('\n'), events, forge, recordings };
}

/** The payloads of the events of `kind`, without where their output was kept. */
export function payloadsOf(events: readonly RunEvent[], kind: RunEvent['kind']) {
  return recordedPayloadsOf(events, kind).map((payload) =>
    Object.fromEntries(Object.entries(payload).filter(([key]) => key !== 'recordings')),
  );
}

/** The payloads of the events of `kind` as recorded. */
export function recordedPayloadsOf(events: readonly RunEvent[], kind: RunEvent['kind']) {
  return events.flatMap((event) => (event.kind === kind ? [event.payload] : []));
}

/** The `agent/report` payloads of `judge-case` calls, without the pull request's classification. */
export function judgeReports(events: readonly RunEvent[]) {
  return events.flatMap((event) =>
    event.kind === 'agent/report' && event.payload.stage === 'verify' ? [event.payload] : [],
  );
}

function forgeFor(head: string, headRef: string) {
  return fakeForge({
    pullRequest: vi.fn(async () => ({
      ...{ number: 5, url: 'u', title: 'T', body: '', author: 'someone', headSha: head },
      ...{ headRef, headRepo: 'o/r', baseRef: 'main', baseSha: 'b'.repeat(40) },
      ...{ draft: false, labels: [], mergeability: 'clean' as const },
    })),
    checks: vi.fn(async () => [{ name: 'ci', conclusion: 'success' as const }]),
  });
}
