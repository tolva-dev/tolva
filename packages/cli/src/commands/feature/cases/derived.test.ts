import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { Agent } from '@tolva/agents';
import { claimCasesSchema, type RunEvent } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { parse } from 'yaml';
import { describe, expect, it, vi } from 'vitest';
import { run } from '../../../runtime/cli/run.ts';
import { memoryReader } from '../../../runtime/history/events.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { fakeForge, pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { featureCasesCommand } from './index.ts';

const listed = 'Lists orders.';
const empty = 'Listing no orders prints nothing.';
const feature = [
  '---',
  'id: order-list',
  'status: invariant',
  '---',
  '# Order list',
  '',
  '## Claims',
  '',
  `- ${listed}`,
  `- ${empty}`,
  '',
].join('\n');
const existing = `# Written by hand.\n- { claim: ${listed}, run: node a.js list }\n`;
const repository = {
  '.tolva/features/order-list.md': feature,
  '.tolva/features/order-list.cases.yml': existing,
};
const reply = (claim: string) => ({
  cases: [
    {
      feature: 'order-list',
      claim,
      run: 'node a.js list --empty',
      exit: null,
      stdout: null,
      stderr: null,
    },
  ],
});

const sawChange: boolean[] = [];

function agentReplying(result: unknown): Agent & { run: ReturnType<typeof vi.fn> } {
  const report = {
    status: 'done',
    summary: 'Drafted.',
    result: { proposed: [], ...(result as object) },
    changes: [],
    blockers: [],
    intents: [],
  };
  const message = JSON.stringify(report);
  const replied = async ({ cwd }: { cwd: string }) => {
    sawChange.push(existsSync(join(cwd, 'a.js')));
    return { agent: 'claude', ok: true, message };
  };
  return { name: 'claude', run: vi.fn(replied) };
}

async function cases(root: string, forge: Forge, agent: Agent, ...args: string[]) {
  return casesSeeing([], root, forge, agent, ...args);
}

/** The command with earlier run log events to read, such as the proposals tolva opened. */
async function casesSeeing(
  events: RunEvent[],
  root: string,
  forge: Forge,
  agent: Agent,
  ...args: string[]
) {
  const io = fakeIo({}, { cwd: root, history: memoryReader(events) });
  const command = featureCasesCommand(
    async () => forge,
    () => ({ reviewer: agent, refuter: agent }),
  );
  const code = await run(['feature:cases', ...args], [command] as never, io);
  return { code, out: io.out.join('\n'), err: io.err.join('\n') };
}

function promptOf(agent: { run: ReturnType<typeof vi.fn> }): string {
  return String((agent.run.mock.calls[0]?.[0] as { prompt?: string } | undefined)?.prompt);
}

describe('feature:cases for uncovered claims', () => {
  it('drafts only the claims without a case and appends them to the owner file', async () => {
    const { root, git, remote } = await repositoryWithRemote(repository);
    const target = { url: remote, username: 'x-access-token', password: 'token' };
    const agent = agentReplying(reply(empty));
    const { out } = await cases(root, fakeForge({ pushTarget: vi.fn(async () => target) }), agent);
    expect(out).toContain('order-list: 1 new case(s) in .tolva/features/order-list.cases.yml');
    expect(promptOf(agent)).toContain(empty);
    expect(promptOf(agent)).not.toContain(`- ${listed}`);
    git('fetch', '-q', 'origin');
    const text = git('show', 'origin/tolva/claim-cases:.tolva/features/order-list.cases.yml');
    expect(text.startsWith(existing)).toBe(true);
    expect(claimCasesSchema.parse(parse(text)).map((each) => each.claim)).toEqual([listed, empty]);
  });

  it('drops a case for a claim that already has one', async () => {
    const { root } = await repositoryWithRemote(repository);
    const { out } = await cases(root, fakeForge(), agentReplying(reply(listed)), '--dry-run');
    expect(out).toContain('names no claim of the feature: "Lists orders."');
  });

  it('derives cases from a pull request in a worktree of its head, with its diff', async () => {
    const repo = await repositoryWithRemote(repository);
    repo.git('switch', '-q', '-c', 'feature');
    await writeFiles(repo.root, { 'a.js': 'console.log("--empty");\n' });
    repo.git('add', '.');
    repo.git('commit', '-qm', 'change');
    repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
    const head = repo.git('rev-parse', 'HEAD');
    repo.git('switch', '-q', 'main');
    const forge = fakeForge({
      pullRequest: vi.fn(async () => pullDetails({ number: 5, headSha: head })),
      changedFiles: vi.fn(async () => ['src/order_list.js']),
    });
    const agent = agentReplying(reply(empty));
    const { out } = await cases(repo.root, forge, agent, '--pr', '5', '--dry-run');
    expect(out).toContain('order-list: 1 new case(s)');
    expect(out).toContain('Would open a pull request from tolva/claim-cases-pr-5');
    expect(promptOf(agent)).toContain('Diff of pull request #5');
    expect(promptOf(agent)).toContain('+console.log("--empty");');
    expect(sawChange.at(-1)).toBe(true);
  });

  it('calls no agent for a pull request that touches no uncovered feature', async () => {
    const { root } = await repositoryWithRemote(repository);
    const agent = agentReplying(reply(empty));
    const forge = fakeForge({
      pullRequest: vi.fn(async () => pullDetails({ number: 5, headSha: 'abc' })),
      changedFiles: vi.fn(async () => ['README.md']),
    });
    const { out } = await cases(root, forge, agent, '--pr', '5', '--json');
    expect(JSON.parse(out).result).toMatchObject({ pull: 5, head: 'abc', features: [] });
    expect(agent.run).not.toHaveBeenCalled();
  });

  const proposalPull = (number: number, headRef = 'tolva/claim-cases-pr-4') => ({
    ...{ number, headSha: 'p', headRef, draft: false },
  });
  const opened = (number: number, cases: string[]) =>
    ({
      ...{ id: `w${number}`, run: 'r', at: '2026-12-01T00:00:00.000Z', v: 1, repo: 'o/r' },
      ...{ subject: { kind: 'repository' }, version: null, kind: 'write' },
      payload: {
        ...{ kind: 'pull-open', as: 'tolva', expected: {}, outcome: 'applied', number },
        ...{
          payload: { branch: 'tolva/claim-cases-pr-4', cases },
          source: { command: 'feature:cases' },
        },
      },
    }) as unknown as RunEvent;
  const forgeWith = (open: ReturnType<typeof proposalPull>[], headRepo = 'o/r', head = 'h') =>
    fakeForge({
      openPullRequests: vi.fn(async () => open),
      pullRequest: vi.fn(async (number: number) =>
        number === 5
          ? pullDetails({ number, title: 'Fix order-list', headSha: head })
          : pullDetails({ number, headRepo, body: '<!-- tolva:claim-cases order-list -->' }),
      ),
    });

  it('skips a feature an open proposal tolva opened already covers', async () => {
    const { root } = await repositoryWithRemote(repository);
    const agent = agentReplying(reply(empty));
    const seen = [opened(8, ['order-list'])];
    const { out } = await casesSeeing(seen, root, forgeWith([proposalPull(8)]), agent, '--pr', '5');
    expect(out).toContain('#5 touches no goal or invariant feature');
    expect(agent.run).not.toHaveBeenCalled();
  });

  it.each([
    ['a pull request tolva did not open, with markers in its body', [], 'o/r'],
    [
      'a fork named like a proposal, even with a recorded number',
      [opened(8, ['order-list'])],
      'x/r',
    ],
  ])('is not suppressed by %s', async (_name, events, headRepo) => {
    const { root, git } = await repositoryWithRemote(repository);
    git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
    const agent = agentReplying(reply(empty));
    const forge = forgeWith([proposalPull(8)], headRepo, git('rev-parse', 'HEAD'));
    const { out, err } = await casesSeeing(events, root, forge, agent, '--pr', '5', '--dry-run');
    expect(err).toBe('');
    expect(out).toContain('order-list: 1 new case(s)');
  });

  it('refuses a --pr that is not a number', async () => {
    const { root } = await repositoryWithRemote(repository);
    const { code, err } = await cases(root, fakeForge(), agentReplying(reply(empty)), '--pr', 'x');
    expect(code).not.toBe(0);
    expect(err).toContain('--pr must be a pull request number');
  });
});
