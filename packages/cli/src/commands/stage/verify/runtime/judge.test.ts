import type { Agent } from '@tolva/agents';
import { describe, expect, it } from 'vitest';
import type { AgentPicker } from '../../../../runtime/agents.ts';
import { optedIn, payloadsOf, pullRequest, verify } from './runtime.fixtures.ts';

const feature = '---\nid: greet\nstatus: invariant\n---\n\n# Greet\n\n## Claims\n\n- Greets.\n';
const cases = '- claim: Greets.\n  run: cat greeting.txt\n  judge: A friendly greeting.\n';
const base = {
  'greeting.txt': 'hello there\n',
  '.tolva/features/greet.md': feature,
  '.tolva/features/greet.cases.yml': cases,
};

function judging(result: unknown, status = 'done'): { picker: AgentPicker; prompts: string[] } {
  const prompts: string[] = [];
  const message = JSON.stringify({
    ...{ status, summary: 'Judged.', result, changes: [], intents: [] },
    blockers: status === 'done' ? [] : [{ kind: 'information', detail: 'too vague' }],
  });
  const agent: Agent = {
    name: 'claude',
    run: async (request) => {
      prompts.push(request.prompt);
      return { agent: 'claude', ok: true, message };
    },
  };
  return { picker: () => ({ reviewer: agent, refuter: agent }), prompts };
}

describe('stage:verify judged claim cases', () => {
  it('blocks on a failing verdict that quotes the recorded output', async () => {
    const { root, head } = await pullRequest(base, { 'greeting.txt': 'go away\n' });
    const verdict = { verdict: 'fail', reason: 'it is hostile', evidence: 'go away' };
    const { picker, prompts } = judging(verdict);
    const { code, out, events } = await verify(root, head, optedIn, 'feature', picker);
    expect(code).toBe(1);
    expect(prompts[0]).toContain('A friendly greeting.');
    expect(prompts[0]).toContain('go away');
    expect(payloadsOf(events, 'claim/result')).toEqual([
      {
        ...{ feature: 'greet', claim: 'Greets.', side: 'head', result: 'fail' },
        reason: 'it is hostile ("go away")',
      },
    ]);
    expect(payloadsOf(events, 'agent/report')).toMatchObject([{ stage: 'verify', outcome: 'ran' }]);
    expect(out).toContain('fail: it is hostile ("go away") (judged by claude)');
  });

  it('passes on a passing verdict', async () => {
    const { root, head } = await pullRequest(base, { 'other.txt': '' });
    const { picker } = judging({ verdict: 'pass', reason: 'friendly', evidence: 'hello there' });
    const { code, out } = await verify(root, head, optedIn, 'feature', picker);
    expect(code).toBe(0);
    expect(out).toContain('| pass (judged by claude) |');
  });

  it.each([
    {
      name: 'a verdict quoting text the output lacks',
      agent: judging({ verdict: 'fail', reason: 'r', evidence: 'invented' }).picker,
      reason: 'claude quoted text the output does not contain',
    },
    {
      name: 'a blocked agent',
      agent: judging({ verdict: 'pass', reason: 'r', evidence: null }, 'blocked').picker,
      reason: 'not judged: claude blocked: Judged. Blockers: information: too vague',
    },
    {
      name: 'no agent on the machine',
      agent: undefined,
      reason: 'not judged: agents needed; none of these is on the PATH: claude',
    },
  ])('records an error and does not block on $name', async ({ agent, reason }) => {
    const { root, head } = await pullRequest(base, { 'greeting.txt': 'go away\n' });
    const { code, events } = await verify(root, head, optedIn, 'feature', agent);
    expect(code).toBe(0);
    expect(payloadsOf(events, 'claim/result')).toEqual([
      { feature: 'greet', claim: 'Greets.', side: 'head', result: 'error', reason },
    ]);
  });

  it('never asks the agent when the exact checks already fail', async () => {
    const exact = cases.replace('  judge:', '  stdout: hello\n  judge:');
    const changed = { ...base, '.tolva/features/greet.cases.yml': exact };
    const { root, head } = await pullRequest(changed, { 'greeting.txt': 'go away\n' });
    const { picker, prompts } = judging({ verdict: 'pass', reason: 'r', evidence: null });
    const { code } = await verify(root, head, optedIn, 'feature', picker);
    expect(code).toBe(1);
    expect(prompts).toEqual([]);
  });
});
