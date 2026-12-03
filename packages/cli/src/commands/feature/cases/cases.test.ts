import type { Agent } from '@tolva/agents';
import { claimCasesSchema, type RunEvent } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import { parse } from 'yaml';
import { describe, expect, it, vi } from 'vitest';
import { run } from '../../../runtime/cli/run.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { featureCasesCommand } from './index.ts';

const claim = 'Cancelling an unknown id exits non-zero.';
const feature = (id: string, status: string, claims = [claim]) =>
  ['---', `id: ${id}`, `status: ${status}`, '---', `# ${id}`, '', '## Claims', '']
    .concat(
      claims.map((text) => `- ${text}`),
      '',
    )
    .join('\n');

const repository = {
  '.tolva/features/order-cancel.md': feature('order-cancel', 'invariant'),
  '.tolva/features/order-list.md': feature('order-list', 'goal', ['Lists orders.']),
  '.tolva/features/order-list.cases.yml': '- { claim: Lists orders., run: node a.js }\n',
  '.tolva/features/order-export.md': feature('order-export', 'proposed'),
};

const drafted = [
  {
    feature: 'order-cancel',
    claim,
    run: 'node bin/orders.js cancel nope',
    exit: 1,
    stdout: null,
    stderr: 'not found',
  },
  {
    feature: 'order-cancel',
    claim,
    run: 'curl -fsS localhost:3000',
    exit: null,
    stdout: null,
    stderr: null,
  },
  {
    feature: 'order-export',
    claim,
    run: 'node bin/orders.js export',
    exit: null,
    stdout: null,
    stderr: null,
  },
];

function agentReplying(
  result: unknown,
  status = 'done',
): Agent & { run: ReturnType<typeof vi.fn> } {
  const message = JSON.stringify({
    status,
    summary: 'Drafted.',
    result: { proposed: [], ...(result as object) },
    changes: [],
    blockers: [],
    intents: [],
  });
  return { name: 'claude', run: vi.fn(async () => ({ agent: 'claude', ok: true, message })) };
}

async function cases(root: string, forge: Forge, agent: Agent, ...args: string[]) {
  const events: RunEvent[] = [];
  const io = fakeIo({}, { cwd: root, events: (event) => events.push(event) });
  const command = featureCasesCommand(
    async () => forge,
    () => ({ reviewer: agent, refuter: agent }),
  );
  const code = await run(['feature:cases', ...args], [command] as never, io);
  return { code, out: io.out.join('\n'), events };
}

describe('feature:cases', () => {
  it('drafts cases only for checked features without any and keeps the plain local ones', async () => {
    const { root } = await repositoryWithRemote(repository);
    const agent = agentReplying({ cases: drafted });
    const { code, out, events } = await cases(root, fakeForge(), agent, '--dry-run');
    expect(code).toBe(0);
    expect(out).toContain('order-cancel: 1 new case(s) in .tolva/features/order-cancel.cases.yml');
    expect(out).toContain('  dropped "curl -fsS localhost:3000": runs a network client');
    expect(out).toContain('Would open a pull request from tolva/claim-cases');
    expect(out).not.toContain('order-export');
    expect(out).not.toContain('order-list');
    const prompt = String(
      (agent.run.mock.calls[0]?.[0] as { prompt?: string } | undefined)?.prompt,
    );
    expect(prompt).toContain(claim);
    expect(prompt).not.toContain('Lists orders.');
    expect(events.map((event) => [event.kind, event.payload])).toMatchObject([
      ['agent/task', { stage: 'cases', task: { kind: 'draft-claim-cases', mode: 'judgment' } }],
      ['agent/report', { stage: 'cases', agent: 'claude', outcome: 'ran' }],
    ]);
  });

  it('opens a pull request with the cases file, whose merge is the approval', async () => {
    const { root, git, remote } = await repositoryWithRemote(repository);
    const target = { url: remote, username: 'x-access-token', password: 'token' };
    const forge = fakeForge({ pushTarget: vi.fn(async () => target) });
    const { code, out } = await cases(root, forge, agentReplying({ cases: drafted }));
    expect(code).toBe(0);
    expect(out).toContain('Opened https://github.com/o/r/pull/3');
    git('fetch', '-q', 'origin');
    const text = git('show', 'origin/tolva/claim-cases:.tolva/features/order-cancel.cases.yml');
    expect(text).toMatch(/^# Drafted by tolva/);
    expect(claimCasesSchema.parse(parse(text))).toEqual([
      { claim, run: 'node bin/orders.js cancel nope', exit: 1, stderr: 'not found' },
    ]);
    const [input] = vi.mocked(forge.createPullRequest).mock.calls[0] ?? [];
    expect(input).toMatchObject({ head: 'tolva/claim-cases', base: 'main' });
    expect(input?.body).toContain('Merging this pull request is the approval');
    expect(input?.body).toContain('  - dropped "curl -fsS localhost:3000": runs a network client');
    expect(input?.body).toContain('<!-- tolva:claim-cases order-cancel -->');
  });

  it('calls no agent when every checked feature has cases', async () => {
    const { root } = await repositoryWithRemote({
      '.tolva/features/order-list.md': repository['.tolva/features/order-list.md'],
      '.tolva/features/order-list.cases.yml': repository['.tolva/features/order-list.cases.yml'],
    });
    const agent = agentReplying({ cases: [] });
    const { out } = await cases(root, fakeForge(), agent);
    expect(out).toBe(
      'Every claim of the goal and invariant features on main has a case or an open proposal for one.',
    );
    expect(agent.run).not.toHaveBeenCalled();
  });

  it('proposes nothing when the agent declines or no case is usable', async () => {
    const { root } = await repositoryWithRemote(repository);
    const declined = await cases(root, fakeForge(), agentReplying({ cases: [] }, 'declined'));
    expect(declined.out).toContain('Drafting by claude declined: Drafted.');
    const unusable = await cases(root, fakeForge(), agentReplying({ cases: [drafted[1]] }));
    expect(unusable.out).toContain('No case was usable; nothing to propose.');
  });

  it('leaves an open claim cases pull request alone', async () => {
    const { root } = await repositoryWithRemote(repository);
    const open = { number: 7, url: 'https://github.com/o/r/pull/7' };
    const forge = fakeForge({ findOpenPullRequest: vi.fn(async () => open) });
    const { out } = await cases(root, forge, agentReplying({ cases: drafted }));
    expect(out).toBe('A claim cases pull request is already open: https://github.com/o/r/pull/7');
  });
});
