import type { Agent } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { refute, refuteTask } from './refute.ts';
import { refuteReply } from './refute.fixtures.ts';

const finding = { path: 'a.ts', line: 1, severity: 'high' as const, title: 'Null', reasoning: 'r' };
const pull = { title: 't', body: '', diff: '', repository: 'o/r', head: 'abc' };

function refuter(message: string): Agent {
  return {
    name: 'claude',
    capabilities: { structuredOutput: true },
    run: vi.fn(async () => ({ agent: 'claude', ok: true, message, session: 's' })),
  };
}

describe('refute', () => {
  it('sends a refute task with the schema natively and reads the verdict from the report', async () => {
    const agent = refuter(refuteReply('refuted', 'guarded above'));
    const checked = await refute(finding, { refuter: agent, cwd: '/w', pull });
    expect(checked).toMatchObject({
      verdict: 'refuted',
      reason: 'guarded above',
      runs: [{ agent: 'claude', session: 's', rounds: 1 }],
    });
    const prompt = vi.mocked(agent.run).mock.calls[0]?.[0];
    expect(prompt).toMatchObject({ cwd: '/w', mode: 'read', schema: { type: 'object' } });
    expect(prompt?.prompt).toContain('Repository: o/r\nHead: abc');
  });

  it('leaves the finding unverified when the refuter is blocked', async () => {
    const blocked = JSON.parse(refuteReply('confirmed', 'cannot read it'));
    const agent = refuter(JSON.stringify({ ...blocked, status: 'blocked' }));
    expect(await refute(finding, { refuter: agent, cwd: '/w', pull })).toMatchObject({
      verdict: 'unverified',
    });
  });

  it('bounds the task by the deadline', () => {
    const task = refuteTask(finding, {
      refuter: refuter(''),
      cwd: '/w',
      pull,
      deadline: Date.now() + 5_000,
    });
    expect(task).toMatchObject({
      kind: 'refute',
      mode: 'judgment',
      context: { repository: 'o/r' },
    });
    expect(task.budget.timeoutMs).toBeLessThanOrEqual(5_000);
  });
});
