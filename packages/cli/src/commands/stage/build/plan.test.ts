import type { Agent } from '@tolva/agents';
import type { RunEvent } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { approvedBody, items, plannedBody } from './build.fixtures.ts';
import { discussionsDue } from './due.ts';
import { buildCommand } from './index.ts';
import { recordedPlan } from './plan-step.ts';

const files = {
  '.tolva/features/order-cancel.md':
    '---\nid: order-cancel\nstatus: goal\n---\n# Cancel an order\n\n## Claims\n\n- cancels\n',
  'src/csv.ts': 'export const csv = 1;\n',
};

const goal = ['tolva:idea', 'tolva:discussing', 'tolva:spec-approved', 'tolva:features-goal'];

function idea(body = approvedBody(), extra: string[] = []): Issue {
  const labels = [...goal, ...extra];
  return { number: 5, url: 'u/5', title: 'Export orders', body, labels, state: 'open' };
}

function planned(number: number, key: string, state: 'open' | 'closed' = 'open'): Issue {
  const body = `x\n<!-- tolva:fingerprint plan/5/${key} -->\n<!-- tolva:own -->`;
  return { number, url: `u/${number}`, title: key, body, labels: ['tolva:planned'], state };
}

function forgeWith(issue: Issue, labeled: Issue[] = []) {
  let body = issue.body;
  const forge = fakeForge({
    openIssues: vi.fn(async (label: string) => (label === 'tolva:features-goal' ? [issue] : [])),
    labeledIssues: vi.fn(async () => labeled),
    issue: vi.fn(async () => ({ ...issue, body, pull: false })),
    issueComments: vi.fn(async () => [
      { author: 'owner', body: 'Mind src/csv.ts please', createdAt: '2026-11-01T00:00:00Z' },
    ]),
  });
  vi.mocked(forge.updateIssue).mockImplementation(async (number, changes) => {
    body = changes.body ?? body;
    return { ...issue, number, body };
  });
  vi.mocked(forge.createIssue).mockImplementation(async (input) => ({
    ...input,
    number: 20 + labeled.length + vi.mocked(forge.createIssue).mock.calls.length,
    url: 'u',
    state: 'open',
  }));
  return forge;
}

function agentReplying(plan: unknown = { items }): Agent {
  const message = JSON.stringify({
    status: 'done',
    summary: 'planned',
    result: plan,
    changes: [],
    blockers: [],
    intents: [],
  });
  return {
    name: 'claude',
    capabilities: { structuredOutput: true },
    run: vi.fn(async () => ({ agent: 'claude', ok: true, message })),
  };
}

describe('stage:build on a goal idea', () => {
  it('records the plan, then opens the first planned issue the limit allows', async () => {
    const forge = forgeWith(idea());
    const agent = agentReplying();
    const { envelope, events } = await build(forge, agent);
    expect(envelope.result.ideas).toEqual([
      {
        number: 5,
        outcome: 'plan-partial',
        issues: [21],
        reason: '1 of 2 planned issues are open; the rest open on later runs',
      },
    ]);
    const prompt = vi.mocked(agent.run).mock.calls[0]?.[0].prompt ?? '';
    expect(prompt).toContain('- order-cancel: emails the owner');
    expect(prompt).toContain('order-cancel (goal): Cancel an order');
    expect(prompt).toContain('export const csv = 1;');
    const [recorded] = vi.mocked(forge.updateIssue).mock.calls[0] ?? [];
    expect(recorded).toBe(5);
    const body = vi.mocked(forge.updateIssue).mock.calls.at(-1)?.[1].body ?? '';
    expect(body).toMatch(/^<!-- tolva:discussion round=2 spec=[0-9a-f]{12} plan=[0-9a-f]{12} -->/);
    expect(body).toContain('- [ ] `csv-writer`: Add a CSV writer · #21');
    const created = vi.mocked(forge.createIssue).mock.calls[0]?.[0];
    expect(created).toMatchObject({ title: 'Add a CSV writer', labels: ['tolva:planned'] });
    expect(created?.body).toContain('- `order-export`: exports CSV');
    expect(created?.body).toContain('Refs #5');
    expect(created?.body).toContain('<!-- tolva:fingerprint plan/5/csv-writer -->');
    expect(forge.createIssue).toHaveBeenCalledTimes(1);
    expect(forge.addLabels).not.toHaveBeenCalled();
    expect(events.find((event) => event.kind === 'agent/report')?.payload).toMatchObject({
      stage: 'build',
    });
  });

  it('records a plan that reads back as written, mentions and all', async () => {
    const mention = [{ ...items[0], body: 'Ask @alice <!-- tolva:own --> first.' }, items[1]];
    const forge = forgeWith(idea());
    await build(forge, agentReplying({ items: mention }));
    const body = vi.mocked(forge.updateIssue).mock.calls.at(-1)?.[1].body ?? '';
    expect(body).toContain('Ask `@alice`  first.');
    expect(recordedPlan(body)).toMatchObject([{ key: 'csv-writer' }, { key: 'cancel-mail' }]);
  });

  it('opens the rest of a recorded plan without a model call, then labels the idea', async () => {
    const forge = forgeWith(idea(plannedBody()), [planned(21, 'csv-writer')]);
    const agentsFor = vi.fn();
    const { envelope } = await build(forge, agentReplying(), [], agentsFor);
    expect(envelope.result.ideas).toEqual([
      { number: 5, outcome: 'plan-opened', issues: [21, 22] },
    ]);
    expect(agentsFor).not.toHaveBeenCalled();
    const created = vi.mocked(forge.createIssue).mock.calls[0]?.[0];
    expect(created?.title).toBe('Email the owner on cancel');
    expect(created?.body).toContain('- #21 (`csv-writer`)');
    expect(forge.addLabels).toHaveBeenCalledWith(5, ['tolva:planned'], 'issue');
    const comment = vi.mocked(forge.comment).mock.calls[0]?.[1] ?? '';
    expect(comment).toContain('planned as 2 issues, one pull request each: #21, #22');
    const body = vi.mocked(forge.updateIssue).mock.calls.at(-1)?.[1].body ?? '';
    expect(body).toContain('`cancel-mail`: Email the owner on cancel · #22');
  });

  it('never opens an item again once its issue is closed', async () => {
    const labeled = [planned(21, 'csv-writer', 'closed'), planned(22, 'cancel-mail')];
    const forge = forgeWith(idea(plannedBody()), labeled);
    const { envelope } = await build(forge, agentReplying());
    expect(envelope.result.ideas[0]).toMatchObject({ outcome: 'plan-opened', issues: [21, 22] });
    expect(forge.createIssue).not.toHaveBeenCalled();
  });

  it.each([
    ['an edited plan', plannedBody().replace('Add a CSV writer', 'Add a PDF writer'), { items }],
    [
      'a plan with a claim the spec lacks',
      approvedBody(),
      { items: [{ ...items[0], featureClaims: [{ feature: 'order-export', claim: 'PDF' }] }] },
    ],
  ])('skips %s without writing', async (_name, body, plan) => {
    const forge = forgeWith(idea(body));
    const { envelope } = await build(forge, agentReplying(plan));
    expect(envelope.result.ideas[0]).toMatchObject({ outcome: 'skipped' });
    expect(forge.updateIssue).not.toHaveBeenCalled();
    expect(forge.createIssue).not.toHaveBeenCalled();
  });

  it('plans an idea again around an item over its budget, then closes that item', async () => {
    const over = { ...planned(21, 'csv-writer'), labels: ['tolva:planned', 'tolva:replan'] };
    const forge = forgeWith(idea(), [over, planned(22, 'cancel-mail')]);
    const read = vi.mocked(forge.issue).getMockImplementation();
    vi.mocked(forge.issue).mockImplementation(async (number) =>
      number === 21 ? { ...over, pull: false } : (read?.(number) as never),
    );
    const split = [
      { ...items[0], key: 'csv-rows' },
      { ...items[1], dependsOn: ['csv-rows'] },
    ];
    const agent = agentReplying({ items: split });
    const { envelope } = await build(forge, agent);
    expect(envelope.result.ideas[0]).toMatchObject({ outcome: 'plan-opened' });
    const prompt = vi.mocked(agent.run).mock.calls[0]?.[0].prompt ?? '';
    expect(prompt).toContain('- `csv-writer` (over its budget of ? lines): csv-writer');
    expect(prompt).toContain(
      '- feature-slice (at most 500 lines): One planned pull request of an approved spec',
    );
    expect(forge.updateIssue).toHaveBeenCalledWith(21, { state: 'closed' });
    expect(vi.mocked(forge.comment).mock.calls.map(([number]) => number)).toContain(21);
  });

  it('refuses a new plan that reuses the key of an item over its budget', async () => {
    const over = { ...planned(21, 'csv-writer'), labels: ['tolva:planned', 'tolva:replan'] };
    const forge = forgeWith(idea(), [over]);
    const { envelope } = await build(forge, agentReplying());
    expect(envelope.result.ideas[0]).toMatchObject({
      outcome: 'skipped',
      reason: expect.stringContaining('is an earlier item'),
    });
  });

  it('plans without writing on --dry-run', async () => {
    const forge = forgeWith(idea());
    const { envelope } = await build(forge, agentReplying(), '--dry-run');
    expect(envelope.result.ideas[0]).toMatchObject({ outcome: 'planned' });
    expect(envelope.effects.every((effect: { applied: boolean }) => !effect.applied)).toBe(true);
    expect(forge.updateIssue).not.toHaveBeenCalled();
    expect(forge.createIssue).not.toHaveBeenCalled();
  });

  it('counts goal ideas not planned yet for the daemon', async () => {
    expect(await discussionsDue(forgeWith(idea()))).toBe(1);
    expect(await discussionsDue(forgeWith(idea(plannedBody(), ['tolva:planned'])))).toBe(0);
  });
});

async function build(
  forge: ReturnType<typeof fakeForge>,
  agent: Agent,
  argv: string | string[] = [],
  agentsFor: (...args: never[]) => unknown = () => ({ reviewer: agent, refuter: agent }),
) {
  const { root } = await repositoryWithRemote(files);
  const events: RunEvent[] = [];
  const io = fakeIo({}, { cwd: root, events: (event) => events.push(event) });
  const command = buildCommand(async () => forge, agentsFor as never);
  const code = await run(['stage:build', '--json', ...[argv].flat()], [command] as never, io);
  expect(code).toBe(0);
  return { envelope: JSON.parse(io.out.join('\n')), events };
}
