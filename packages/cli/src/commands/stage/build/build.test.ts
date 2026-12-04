import type { Agent } from '@tolva/agents';
import type { RunEvent } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { buildCommand } from './index.ts';

const files = {
  '.tolva/purpose.md': '# Purpose\n\nA CLI for traders.\n',
  '.tolva/features/order-cancel.md':
    '---\nid: order-cancel\nstatus: invariant\n---\n# Cancel an order\n\n## Claims\n\n- cancels\n',
  'src/orders.ts': 'export const orders = [];\n',
};

const labels = ['tolva:idea', 'tolva:triage:in-scope', 'tolva:discussing'];
const summaryOf = (mark: string) =>
  `<!-- tolva:discussion ${mark} -->\nOld summary\n\n**Decisions made**\n\n- Orders only\n\n` +
  '**Open questions**\n\n_None._\n<!-- tolva:discussion-end -->\n\n';

function idea(body = 'Export orders from src/orders.ts.', extra: string[] = []): Issue {
  return {
    number: 5,
    url: 'u/5',
    title: 'Export orders',
    body,
    labels: [...labels, ...extra],
    state: 'open',
  };
}

const result = {
  summary: 'Export fits the purpose. <!-- tolva:own -->',
  questions: [{ id: 'format', text: 'Which format?', options: ['CSV', 'JSON'] }],
  specDraft: {
    goal: 'Export orders.',
    scope: 'The orders list.',
    nonGoals: 'Imports.',
    acceptanceClaims: [{ feature: 'order-export', claim: 'exports CSV' }],
  },
  decisionsRecorded: ['CSV first'],
};

function agentReplying(reply: unknown = result): Agent {
  const message = JSON.stringify({
    status: 'done',
    summary: 'round',
    result: reply,
    changes: [],
    blockers: [],
    intents: [{ kind: 'comment', body: 'Let me build it now' }],
  });
  return {
    name: 'claude',
    capabilities: { structuredOutput: true },
    run: vi.fn(async () => ({ agent: 'claude', ok: true, message })),
  };
}

const roundComment = (at: string) => ({
  author: 'tolva',
  body: 'Build round 1\n\n<!-- tolva:own -->',
  createdAt: at,
});

function forgeWith(issue: Issue, comments: { author: string; body: string; createdAt: string }[]) {
  const forge = fakeForge({
    openIssues: vi.fn(async () => [issue]),
    issue: vi.fn(async () => ({ ...issue, pull: false })),
    issueComments: vi.fn(async () => comments),
  });
  vi.mocked(forge.canWrite).mockImplementation(async (who) => who === 'owner');
  return forge;
}

describe('stage:build', () => {
  it('takes the first round: summary in the body, then a round comment', async () => {
    const forge = forgeWith(idea(), []);
    const agent = agentReplying();
    const { code, envelope, events } = await build(forge, agent);
    expect(code).toBe(0);
    const [only] = envelope.result.ideas;
    expect(only).toMatchObject({ number: 5, outcome: 'round', round: 1, questions: 1 });
    expect(only.spec).toMatch(/^[0-9a-f]{12}$/);
    const prompt = vi.mocked(agent.run).mock.calls[0]?.[0].prompt ?? '';
    expect(prompt).toContain('A CLI for traders.');
    expect(prompt).toContain('- order-cancel (invariant): Cancel an order');
    expect(prompt).toContain('Export orders\n\nExport orders from src/orders.ts.');
    expect(prompt).toContain('export const orders = [];');
    const [number, changes] = vi.mocked(forge.updateIssue).mock.calls[0] ?? [];
    expect(number).toBe(5);
    const body = (changes as { body: string }).body;
    expect(body).toMatch(/^<!-- tolva:discussion round=1 spec=[0-9a-f]{12} -->\n/);
    expect(body).toContain('- CSV first');
    expect(body).toContain('- `order-export`: exports CSV');
    expect(
      body.endsWith('<!-- tolva:discussion-end -->\n\nExport orders from src/orders.ts.'),
    ).toBe(true);
    const comment = vi.mocked(forge.comment).mock.calls[0]?.[1] ?? '';
    expect(comment).toContain('**Build round 1**');
    expect(comment).toContain('Export fits the purpose.');
    expect(comment).not.toContain('<!-- tolva:own --> ');
    expect(comment).toContain('`/tolva choose 1a`: CSV');
    expect(comment).toContain('`/tolva approve`');
    const report = events.find((event) => event.kind === 'agent/report');
    expect(report?.payload).toMatchObject({
      stage: 'build',
      outcome: 'ran',
      dropped: [{ kind: 'comment', reason: 'not allowed for build-round' }],
    });
  });

  it('waits without a model call when nobody who may decide wrote since the last round', async () => {
    const comments = [
      roundComment('2026-11-02T00:00:00Z'),
      { author: 'guest', body: 'Please hurry', createdAt: '2026-11-03T00:00:00Z' },
    ];
    const forge = forgeWith(idea(`${summaryOf('round=1')}Export orders.`), comments);
    const agentsFor = vi.fn();
    const { envelope } = await build(forge, agentReplying(), [], agentsFor);
    expect(envelope.result.ideas).toEqual([{ number: 5, outcome: 'waiting' }]);
    expect(agentsFor).not.toHaveBeenCalled();
  });

  it('takes the next round on an owner’s reply, keeping earlier decisions', async () => {
    const comments = [
      { author: 'owner', body: 'Before the round', createdAt: '2026-11-01T00:00:00Z' },
      roundComment('2026-11-02T00:00:00Z'),
      { author: 'owner', body: '/tolva choose 1a CSV please', createdAt: '2026-11-03T00:00:00Z' },
      { author: 'guest', body: 'JSON!', createdAt: '2026-11-03T01:00:00Z' },
    ];
    const forge = forgeWith(idea(`${summaryOf('round=1')}Export orders.`), comments);
    const agent = agentReplying();
    const { envelope, events } = await build(forge, agent);
    expect(envelope.result.ideas[0]).toMatchObject({ outcome: 'round', round: 2 });
    const prompt = vi.mocked(agent.run).mock.calls[0]?.[0].prompt ?? '';
    expect(prompt).toContain('owner (may decide) at 2026-11-03T00:00:00Z:\n/tolva choose 1a');
    expect(prompt).toContain('guest (context only)');
    expect(prompt).not.toContain('Before the round');
    expect(prompt).toContain('Old summary');
    const body = (vi.mocked(forge.updateIssue).mock.calls[0]?.[1] as { body: string }).body;
    expect(body).toContain('- Orders only\n- CSV first');
    expect(body.endsWith('Export orders.')).toBe(true);
    const resolved = events.find((event) => event.kind === 'decision/resolved');
    expect(resolved?.payload).toMatchObject({ topic: 'spec', chosen: ['choose'] });
  });

  it.each([
    ['approve', 'approved', { add: ['tolva:spec-approved'], remove: [] }],
    ['park', 'parked', { add: ['tolva:parked'], remove: ['tolva:discussing'] }],
  ])('applies an owner’s `/tolva %s` on the spec draft', async (verb, outcome, change) => {
    const comments = [
      roundComment('2026-11-02T00:00:00Z'),
      { author: 'owner', body: `/tolva ${verb} looks right`, createdAt: '2026-11-03T00:00:00Z' },
    ];
    const forge = forgeWith(idea(`${summaryOf('round=1 spec=ab12cd')}Export orders.`), comments);
    const agentsFor = vi.fn();
    const { envelope } = await build(forge, agentReplying(), [], agentsFor);
    expect(envelope.result.ideas).toEqual([{ number: 5, outcome, by: 'owner', spec: 'ab12cd' }]);
    expect(forge.addLabels).toHaveBeenCalledWith(5, change.add, 'issue');
    change.remove.forEach((label) =>
      expect(forge.removeLabel).toHaveBeenCalledWith(5, label, 'issue'),
    );
    const comment = vi.mocked(forge.comment).mock.calls[0]?.[1] ?? '';
    expect(comment).toContain(`\`@owner\` chose \`${verb}\``);
    expect(comment).toContain('Reason: looks right');
    expect(agentsFor).not.toHaveBeenCalled();
  });

  it('closes a dropped idea and takes an approval without a draft as a reply', async () => {
    const reply = (body: string) => ({ author: 'owner', body, createdAt: '2026-11-03T00:00:00Z' });
    const drop = [roundComment('2026-11-02T00:00:00Z'), reply('/tolva approve\n/tolva drop')];
    const dropped = forgeWith(idea(`${summaryOf('round=1 spec=ab12cd')}Export.`), drop);
    expect((await build(dropped, agentReplying())).envelope.result.ideas[0]).toMatchObject({
      outcome: 'dropped',
    });
    expect(dropped.updateIssue).toHaveBeenCalledWith(5, { state: 'closed' });
    const approve = [roundComment('2026-11-02T00:00:00Z'), reply('/tolva approve')];
    const draftless = forgeWith(idea(`${summaryOf('round=1')}Export.`), approve);
    const { envelope } = await build(draftless, agentReplying());
    expect(envelope.result.ideas[0]).toMatchObject({ outcome: 'round', round: 2 });
  });

  it('plans the summary and comment without writing them on --dry-run', async () => {
    const forge = forgeWith(idea(), []);
    const { envelope } = await build(forge, agentReplying(), '--dry-run');
    expect(envelope.effects.map((effect: { applied: boolean }) => effect.applied)).toEqual([
      false,
      false,
    ]);
    expect(forge.updateIssue).not.toHaveBeenCalled();
    expect(forge.comment).not.toHaveBeenCalled();
  });

  it('skips parked and approved discussions and other issues', async () => {
    const forge = forgeWith(idea('Export', ['tolva:parked']), []);
    const { envelope } = await build(forge, agentReplying());
    expect(envelope.result.ideas).toEqual([]);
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
  return { code, envelope: JSON.parse(io.out.join('\n')), events };
}
