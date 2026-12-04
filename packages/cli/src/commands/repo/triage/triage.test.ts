import type { Agent } from '@tolva/agents';
import type { RunEvent } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { triageCommand } from './index.ts';

const files = {
  '.tolva/purpose.md': '# Purpose\n\nA CLI for traders.\n\n## Non-goals\n\nA GUI.\n',
  '.tolva/features/order-cancel.md':
    '---\nid: order-cancel\nstatus: goal\n---\n# Cancel an order\n\n## Claims\n\n- cancels\n',
};

function idea(number: number, title: string, labels = ['tolva:idea']): Issue {
  return { number, url: `u/${number}`, title, body: `Body of ${number}`, labels, state: 'open' };
}

function agentReplying(result: unknown, extra: Record<string, unknown> = {}): Agent {
  const message = JSON.stringify({
    status: 'done',
    summary: 'triaged',
    result,
    changes: [],
    blockers: [],
    intents: [],
    ...extra,
  });
  return {
    name: 'claude',
    capabilities: { structuredOutput: true },
    run: vi.fn(async () => ({ agent: 'claude', ok: true, message })),
  };
}

function forgeWith(ideas: Issue[]) {
  const issue = async (number: number) => {
    const found = ideas.find((each) => each.number === number);
    if (!found) throw new Error(`no issue #${number}`);
    return { ...found, pull: false };
  };
  return fakeForge({ openIssues: vi.fn(async () => ideas), issue: vi.fn(issue) });
}

const nonGoal = {
  classification: 'non-goal',
  duplicateOf: null,
  reproduction: null,
  rationale: 'The purpose lists a GUI as a non-goal. <!-- tolva:own -->',
};

describe('repo:triage', () => {
  it('labels and comments each untriaged idea, from context code assembled', async () => {
    const forge = forgeWith([
      idea(3, 'A desktop GUI'),
      idea(2, 'Export orders', ['tolva:idea', 'tolva:triage:in-scope']),
    ]);
    const agent = agentReplying(nonGoal, {
      intents: [{ kind: 'comment', body: 'Let me build it now' }],
    });
    const { code, envelope, events } = await triage(forge, agent);
    expect(code).toBe(0);
    expect(envelope.result.ideas).toEqual([
      { number: 3, outcome: 'triaged', classification: 'non-goal' },
    ]);
    const prompt = vi.mocked(agent.run).mock.calls[0]?.[0].prompt ?? '';
    expect(prompt).toContain('A CLI for traders.');
    expect(prompt).toContain('- order-cancel (goal): Cancel an order');
    expect(prompt).toContain('- #2: Export orders');
    expect(prompt).toContain('A desktop GUI\n\nBody of 3');
    const [number, marker, body] = vi.mocked(forge.upsertComment).mock.calls[0] ?? [];
    expect([number, marker]).toEqual([3, '<!-- tolva:triage -->']);
    expect(body).toContain('The purpose lists a GUI as a non-goal.');
    expect(body).not.toContain('<!-- tolva:own --> ');
    expect(forge.addLabels).toHaveBeenCalledWith(3, ['tolva:triage:non-goal'], 'issue');
    expect(forge.comment).not.toHaveBeenCalled();
    const report = events.find((event) => event.kind === 'agent/report');
    expect(report?.payload).toMatchObject({
      stage: 'triage',
      outcome: 'ran',
      dropped: [{ kind: 'comment', reason: 'not allowed for triage-idea' }],
    });
  });

  it('plans the comment and label without writing them on --dry-run', async () => {
    const forge = forgeWith([idea(3, 'A desktop GUI')]);
    const { envelope } = await triage(forge, agentReplying(nonGoal), '--dry-run');
    expect(envelope.effects.map((effect: { applied: boolean }) => effect.applied)).toEqual([
      false,
      false,
    ]);
    expect(forge.upsertComment).not.toHaveBeenCalled();
    expect(forge.addLabels).not.toHaveBeenCalled();
  });

  it('leaves the idea untriaged when the duplicate it names is not an open idea', async () => {
    const forge = forgeWith([idea(3, 'A desktop GUI')]);
    const duplicate = { ...nonGoal, classification: 'duplicate', duplicateOf: 99 };
    const { envelope } = await triage(forge, agentReplying(duplicate));
    expect(envelope.result.ideas).toEqual([
      { number: 3, outcome: 'skipped', reason: 'duplicate of #99, not an open idea' },
    ]);
    expect(forge.addLabels).not.toHaveBeenCalled();
  });

  it('triages at most `triage.perRun` ideas and defers the rest', async () => {
    const forge = forgeWith([idea(3, 'A desktop GUI'), idea(4, 'A web GUI')]);
    const config = { '.tolva/config.yml': 'triage:\n  perRun: 1\n' };
    const { envelope } = await triage(forge, agentReplying(nonGoal), [], undefined, config);
    expect(envelope.result.ideas).toEqual([
      { number: 3, outcome: 'triaged', classification: 'non-goal' },
      { number: 4, outcome: 'deferred' },
    ]);
  });

  it.each([
    ['discuss', 'discussing', ['tolva:discussing']],
    ['park', 'parked', ['tolva:parked']],
  ])('applies an owner’s `/tolva %s` with a label and a comment', async (verb, outcome, add) => {
    const forge = answeredForge(`/tolva ${verb} worth it`);
    const { envelope, events } = await triage(forge, agentReplying(nonGoal));
    expect(envelope.result.answers).toEqual([{ number: 2, verb, by: 'owner', outcome }]);
    expect(forge.addLabels).toHaveBeenCalledWith(2, add, 'issue');
    const [number, body] = vi.mocked(forge.comment).mock.calls[0] ?? [];
    expect(number).toBe(2);
    expect(body).toContain(`\`@owner\` chose \`${verb}\``);
    expect(body).toContain('Reason: worth it');
    const resolved = events.find((event) => event.kind === 'decision/resolved');
    expect(resolved?.payload).toMatchObject({ topic: 'idea', state: 'answered', chosen: [verb] });
  });

  it('closes a dropped idea, naming who dropped it', async () => {
    const forge = answeredForge('/tolva drop');
    const { envelope } = await triage(forge, agentReplying(nonGoal));
    expect(envelope.result.answers).toEqual([
      { number: 2, verb: 'drop', by: 'owner', outcome: 'dropped' },
    ]);
    expect(forge.updateIssue).toHaveBeenCalledWith(2, { state: 'closed' });
    expect(vi.mocked(forge.comment).mock.calls[0]?.[1]).toContain('`@owner` chose `drop`');
  });

  it('ignores answers from people without write access and those before the triage', async () => {
    const forge = answeredForge('/tolva drop', '2026-11-01T00:00:00Z');
    vi.mocked(forge.issueComments).mockResolvedValue([
      { author: 'owner', body: '/tolva drop', createdAt: '2026-11-01T00:00:00Z' },
      triageComment,
      { author: 'guest', body: '/tolva drop', createdAt: '2026-11-03T00:00:00Z' },
    ]);
    vi.mocked(forge.canWrite).mockImplementation(async (who) => who === 'owner');
    const { envelope } = await triage(forge, agentReplying(nonGoal));
    expect(envelope.result.answers).toEqual([]);
    expect(forge.updateIssue).not.toHaveBeenCalled();
  });

  it('asks no agent when every idea is triaged', async () => {
    const forge = forgeWith([idea(2, 'Export', ['tolva:idea', 'tolva:triage:bug'])]);
    const agentsFor = vi.fn();
    const { envelope } = await triage(forge, agentReplying(nonGoal), [], agentsFor);
    expect(envelope.result.ideas).toEqual([]);
    expect(agentsFor).not.toHaveBeenCalled();
  });
});

const triageComment = {
  author: 'tolva',
  body: 'Triage\n\n<!-- tolva:triage -->\n\n<!-- tolva:own -->',
  createdAt: '2026-11-02T00:00:00Z',
};

/** A triaged idea #2 whose owner answered after the triage comment. */
function answeredForge(answer: string, at = '2026-11-03T00:00:00Z') {
  const forge = forgeWith([idea(2, 'Export orders', ['tolva:idea', 'tolva:triage:in-scope'])]);
  const comments = [triageComment, { author: 'owner', body: answer, createdAt: at }];
  vi.mocked(forge.issueComments).mockResolvedValue(comments);
  vi.mocked(forge.canWrite).mockResolvedValue(true);
  return forge;
}

async function triage(
  forge: ReturnType<typeof fakeForge>,
  agent: Agent,
  argv: string | string[] = [],
  agentsFor: (...args: never[]) => unknown = () => ({ reviewer: agent, refuter: agent }),
  config: Record<string, string> = {},
) {
  const { root } = await repositoryWithRemote({ ...files, ...config });
  const events: RunEvent[] = [];
  const io = fakeIo({}, { cwd: root, events: (event) => events.push(event) });
  const command = triageCommand(async () => forge, agentsFor as never);
  const args = ['repo:triage', '--json', ...[argv].flat()];
  const code = await run(args, [command] as never, io);
  return { code, envelope: JSON.parse(io.out.join('\n')), events };
}
