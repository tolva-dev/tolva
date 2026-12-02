import type { Agent, AgentPrompt } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { noTools } from '@tolva/core';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { pickAgents, pickedRunnerIds } from '../../../runtime/agents.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { findingAttachments, pullAttachments, refutePrompt, reviewPrompt } from './prompts.ts';
import { refutable, runReview } from './review.ts';
import { withWorktree } from '../../../runtime/git/worktree.ts';
import { refuteReply } from './refute.fixtures.ts';
import { reviewReply } from './review.fixtures.ts';

const pull = { title: 'Add sum', body: '', diff: '+const sum = (a, b) => a - b;' };
const finding = {
  path: 'src/sum.ts',
  line: 1,
  severity: 'high',
  title: 'Subtracts',
  reasoning: 'uses -',
};

function agent(name: 'claude' | 'codex', reply: (task: AgentPrompt) => string, ok = true): Agent {
  return {
    name,
    run: vi.fn(async (task: AgentPrompt) => ({ agent: name, ok, message: reply(task) })),
  };
}

describe('runReview', () => {
  it('keeps only findings the refuter confirms', async () => {
    const reviewer = agent(
      'claude',
      () =>
        '```json\n' +
        reviewReply([finding, { ...finding, title: 'Style', severity: 'low' }]) +
        '\n```',
    );
    const refuter = agent('codex', (task) =>
      refuteReply(task.prompt.includes('Subtracts') ? 'confirmed' : 'refuted', 'r'),
    );
    const outcome = await runReview({ reviewer, refuter, cwd: '/w', pull });
    expect(outcome).toMatchObject({
      status: 'ran',
      reviewer: 'claude',
      refuter: 'codex',
      findings: [finding],
      refuted: 1,
    });
    expect(vi.mocked(refuter.run).mock.calls[0]?.[0].cwd).toBe('/w');
  });

  it('treats refutations that never parse as unverified, after asking again', async () => {
    let calls = 0;
    const refuterAgent = agent('codex', () => {
      calls += 1;
      return 'not sure';
    });
    const reviewer = agent('claude', () => reviewReply([finding]));
    const outcome = await runReview({
      reviewer,
      refuter: refuterAgent,
      cwd: '/w',
      pull,
    });
    expect(outcome).toMatchObject({ findings: [], refuted: 0, unverified: 1 });
    expect(calls).toBe(2);
  });

  it('reports reviewer failures and unparsable findings as errors', async () => {
    const failed: Agent = {
      name: 'claude',
      run: async () => ({ agent: 'claude', ok: false, message: '', error: 'timed out' }),
    };
    expect(await runReview({ reviewer: failed, refuter: failed, cwd: '/w', pull })).toMatchObject({
      status: 'error',
      error: 'timed out',
    });
    const prose = agent('claude', () => 'Looks good to me!');
    expect((await runReview({ reviewer: prose, refuter: prose, cwd: '/w', pull })).error).toContain(
      'the reply did not match the schema after 2 rounds',
    );
  });
});

describe('prompts', () => {
  const text = (attachments: { text: string }[]) => attachments.map((a) => a.text).join('\n');

  it('attach the pull request and the finding as data', () => {
    expect(text(pullAttachments(pull))).toContain('Title: Add sum');
    expect(text(pullAttachments(pull))).toContain('Description:\n(none)');
    expect(text(pullAttachments({ ...pull, diff: 'x'.repeat(200_000) }))).toContain(
      '(diff truncated)',
    );
    const refute = findingAttachments(
      { ...finding, severity: 'high', reproduction: 'sum(1, 1)' },
      pull,
    );
    expect(text(refute)).toContain('Finding (high) at src/sum.ts:1: Subtracts');
    expect(text(refute)).toContain('Reproduction: sum(1, 1)');
    expect(
      text(findingAttachments({ ...finding, severity: 'low', line: undefined } as never, pull)),
    ).toContain('at src/sum.ts: Subtracts');
  });

  it('keep the pull request out of the instructions', () => {
    expect(reviewPrompt()).not.toContain('Add sum');
    expect(refutePrompt()).not.toContain('Subtracts');
  });
});

describe('pickAgents', () => {
  const context = (available: string[], order?: string[]) => ({
    config: { repo: undefined, owner: { agents: { order } }, issues: [] },
    env: {},
    system: {
      nodeVersion: '26',
      commandExists: (name: string) => available.includes(name),
      tools: () => noTools,
    },
  });

  it('uses the first two available agents in order, or one for both roles', () => {
    const names = ({ reviewer, refuter }: ReturnType<typeof pickAgents>) => [
      reviewer.name,
      refuter.name,
    ];
    expect(
      names(pickAgents(context(['claude', 'codex'], ['codex', 'claude']), builtins.agents)),
    ).toEqual(['codex', 'claude']);
    expect(names(pickAgents(context(['codex']), builtins.agents))).toEqual(['codex', 'codex']);
  });

  it('names the runners it would pick, for the daemon to limit calls per runner', () => {
    expect(
      pickedRunnerIds(context(['claude', 'codex'], ['codex', 'claude']), builtins.agents),
    ).toEqual(['codex', 'claude']);
    expect(pickedRunnerIds(context([]), builtins.agents)).toEqual([]);
  });

  it('explains when no agent is available', () => {
    expect(() => pickAgents(context([], ['gemini', 'claude']), builtins.agents)).toThrow(
      'none of these is on the PATH: claude',
    );
  });

  it('picks from the registered runners, plugin ones included', () => {
    const gemini = {
      name: 'gemini',
      run: async () => ({ agent: 'gemini', ok: true, message: '' }),
    };
    const runners = [{ id: 'gemini', command: 'gemini-cli', create: () => gemini }];
    const picked = pickAgents(context(['gemini-cli'], ['claude', 'gemini']), runners);
    expect(picked).toMatchObject({ reviewer: gemini, refuter: gemini });
    expect(() => pickAgents(context(['gemini']), runners)).toThrow('on the PATH: gemini');
  });

  it('gives each runner only its own login prefixes, never forge credentials', () => {
    const runner = (id: string, envPrefixes: string[]) => ({
      id,
      command: id,
      envPrefixes,
      create: (env: Record<string, string>) => ({
        name: id,
        run: async () => ({ agent: id, ok: true, message: JSON.stringify(env) }),
        env,
      }),
    });
    const runners = [runner('a', ['A_']), runner('b', ['B_', 'GH_'])];
    const ctx = {
      ...context(['a', 'b'], ['a', 'b']),
      env: { A_KEY: '1', B_KEY: '2', GH_TOKEN: 'gh', PATH: '/bin' },
    };
    const { reviewer, refuter } = pickAgents(ctx, runners) as unknown as Record<
      string,
      { env: Record<string, string> }
    >;
    expect(reviewer?.env).toEqual({ A_KEY: '1', PATH: '/bin' });
    expect(refuter?.env).toEqual({ B_KEY: '2', PATH: '/bin' });
  });

  it('drops the credential prefixes the registered forges declare', () => {
    const runner = {
      id: 'a',
      command: 'a',
      envPrefixes: ['A_', 'FORGE_'],
      create: (env: Record<string, string>) => ({ name: 'a', run: vi.fn(), env }),
    };
    const ctx = { ...context(['a'], ['a']), env: { A_KEY: '1', FORGE_TOKEN: 'f', PATH: '/bin' } };
    const forges = [{ credentialEnvPrefixes: ['FORGE_'] }];
    const { reviewer } = pickAgents(ctx, [runner], forges) as unknown as Record<
      string,
      { env: Record<string, string> }
    >;
    expect(reviewer?.env).toEqual({ A_KEY: '1', PATH: '/bin' });
  });
});

describe('withWorktree', () => {
  it('checks out a revision in a temporary worktree and removes it', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'hello' });
    const { readFile } = await import('node:fs/promises');
    const { join } = await import('node:path');
    const path = await withWorktree(root, 'HEAD', async (cwd) => {
      expect(await readFile(join(cwd, 'a.txt'), 'utf8')).toBe('hello');
      return cwd;
    });
    expect(git('worktree', 'list')).not.toContain(path);
  });
});

describe('runReview summary and risk', () => {
  it('keeps the summary and risk assessment the reviewer returns', async () => {
    const reply = reviewReply([], {
      summary: 'Adds sum.',
      risk: { level: 'medium', riskiest: [{ path: 'src/sum.ts', why: 'math' }] },
    });
    const reviewer = agent('claude', () => reply);
    expect(await runReview({ reviewer, refuter: reviewer, cwd: '/w', pull })).toMatchObject({
      summary: 'Adds sum.',
      risk: { level: 'medium', riskiest: [{ path: 'src/sum.ts', why: 'math' }] },
    });
  });
});

describe('runReview usage and budget', () => {
  it('sums usage over all calls and counts failed refutations as unverified', async () => {
    const reviewer: Agent = {
      name: 'claude',
      run: async () => ({
        agent: 'claude',
        ok: true,
        message: reviewReply([finding]),
        usage: { inputTokens: 1000, outputTokens: 200, costUsd: 0.03 },
      }),
    };
    const refuter: Agent = {
      name: 'codex',
      run: vi.fn(async (task: AgentPrompt) => ({
        agent: 'codex' as const,
        ok: false,
        message: '',
        error: `timed out after ${task.timeoutMs}`,
      })),
    };
    const outcome = await runReview({
      reviewer,
      refuter,
      cwd: '/w',
      pull,
      deadline: Date.now() + 60_000,
    });
    expect(outcome).toMatchObject({ findings: [], refuted: 0, unverified: 1 });
    expect(outcome.usage).toEqual({
      calls: 2,
      inputTokens: 1000,
      outputTokens: 200,
      costUsd: 0.03,
    });
    expect(vi.mocked(refuter.run).mock.calls[0]?.[0].timeoutMs).toBeLessThanOrEqual(60_000);
  });

  it('refutes only the findings the work’s call budget has room for', async () => {
    const findings = [finding, { ...finding, title: 'Second' }, { ...finding, title: 'Third' }];
    const reviewer = agent('claude', () => reviewReply(findings));
    const refuter = agent('codex', () => refuteReply('confirmed', 'r'));
    const outcome = await runReview({ reviewer, refuter, cwd: '/w', pull, maxCalls: 2 });
    expect(refuter.run).toHaveBeenCalledTimes(1);
    expect(outcome).toMatchObject({ findings: [finding], unverified: 2 });
    expect(outcome.calls).toHaveLength(2);
  });

  it.each([
    [undefined, Number.POSITIVE_INFINITY],
    [0, 0],
    [1, 0],
    [4, 3],
  ])('leaves %s calls room for %s refutations', (maxCalls, room) => {
    expect(refutable(maxCalls)).toBe(room);
  });
});
