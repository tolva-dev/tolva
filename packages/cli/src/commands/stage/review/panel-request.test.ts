import type { Agent } from '@tolva/agents';
import { describe, expect, it } from 'vitest';
import type { AgentChoice, PickedAgents } from '../../../runtime/agents.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import type { ReviewRequest } from './kinds.ts';
import { panelCodeReview } from './panel-request.ts';
import { reviewReply } from './review.fixtures.ts';

/** A member that reviews clean, noting the directory it ran in. */
function member(name: string, ran: string[]): Agent {
  return {
    name,
    run: async (prompt) => {
      ran.push(prompt.cwd ?? '');
      return { agent: name, ok: true, message: reviewReply([]) };
    },
  };
}

function request(cwd: string, head: string, agents: Agent[], extra: object = {}): ReviewRequest {
  const picked: PickedAgents = {
    ...{ reviewer: agents[0] as Agent, refuter: agents[0] as Agent },
    chosen: (choice: AgentChoice) => agents.find((agent) => agent.name === choice.agent),
  };
  const ctx = {
    ...{ cwd, env: {}, events: { query: () => [] } },
    config: { repo: undefined, owner: undefined, issues: [] },
  };
  const pull = { title: 'Add sum', body: '', diff: '+x', repository: 'o/r' };
  return { ctx, agentsFor: () => picked, head, pull, ...extra } as unknown as ReviewRequest;
}

const choices = [{ agent: 'claude' }, { agent: 'codex' }, { agent: 'gone' }];

describe('panelCodeReview', () => {
  it.each([
    ['no panel is named', undefined],
    ['fewer than two members are available', [{ agent: 'claude' }, { agent: 'gone' }]],
  ])('is undefined when %s', async (_, panel) => {
    const agents = [member('claude', [])];
    expect(await panelCodeReview(request('/nowhere', 'HEAD', agents, { panel }))).toBeUndefined();
  });

  it('runs the available members in a worktree of the head', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.ts': 'export {};\n' });
    const ran: string[] = [];
    const agents = [member('claude', ran), member('codex', ran)];
    const review = await panelCodeReview(
      request(root, git('rev-parse', 'HEAD'), agents, { panel: choices }),
    );
    expect(review?.outcome).toMatchObject({ status: 'ran', reviewer: 'claude, codex' });
    expect(ran).toHaveLength(2);
    expect(ran.every((cwd) => cwd.endsWith('/tree') && cwd !== root)).toBe(true);
  });

  it('skips the members the work type budget has no room for', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.ts': 'export {};\n' });
    const agents = [member('claude', []), member('codex', [])];
    const settings = { budget: { calls: 1 } };
    const review = await panelCodeReview(
      request(root, git('rev-parse', 'HEAD'), agents, { panel: choices, settings }),
    );
    expect(review?.reviews[1]).toEqual({
      member: 1,
      skipped: "another attempt would make 2 calls, over the work's budget of 1",
    });
  });
});
