import type { RunEvent } from '@tolva/core';
import type { Agent } from '@tolva/agents';
import type { Forge } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge, pullDetails } from '@tolva/runtime/forge/forge.fixtures.ts';
import { commitOnMain, repositoryWithRemote, writeFiles } from '@tolva/runtime/git/git.fixtures.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { pullClassifyStage } from '@tolva/ci/commands/stage/verify/work-type/judge.ts';
import { reviewCommand } from './index.ts';
import { refuteReply } from './refute.fixtures.ts';
import { reviewReply } from './review.fixtures.ts';

async function pullRequest(change: Record<string, string>) {
  const repo = await repositoryWithRemote({
    'src/sum.ts': 'export const sum = (a, b) => a + b;\n',
  });
  repo.git('switch', '-q', '-c', 'feature');
  await writeFiles(repo.root, change);
  repo.git('add', '.');
  repo.git('commit', '-qm', 'change');
  repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
  const head = repo.git('rev-parse', 'HEAD');
  repo.git('switch', '-q', 'main');
  return { ...repo, head };
}

function forgeFor(
  head: string,
  checks = [{ name: 'tolva/verify', conclusion: 'success' as const }],
) {
  return fakeForge({
    pullRequest: vi.fn(async () =>
      pullDetails({ headSha: head, author: 'someone', headRef: 'feature', title: 'Add mul' }),
    ),
    checks: vi.fn(async () => checks),
  });
}

/** The forge as the GitHub App, which may post check runs. */
function appForge(forge: ReturnType<typeof fakeForge>) {
  const bot = { name: 'tolva-bot[bot]', email: 'b@example.com' };
  forge.identity = { kind: 'app', slug: 'tolva-bot', installationId: 7, bot };
  const setCheckRun = vi.fn<NonNullable<Forge['setCheckRun']>>(async () => 'https://x/runs/1');
  return Object.assign(forge, { setCheckRun });
}

function agent(message: string, ok = true): Agent {
  return {
    name: 'claude',
    run: async () => ({ agent: 'claude', ok, message, ...(!ok && { error: 'timed out' }) }),
  };
}

async function review(
  root: string,
  forge: ReturnType<typeof fakeForge>,
  reviewer: Agent,
  ...args: string[]
) {
  const events: RunEvent[] = [];
  const io = fakeIo({}, { cwd: root, events: (event) => typing(event) || events.push(event) });
  const command = reviewCommand(
    async () => forge,
    () => ({ reviewer, refuter: reviewer }),
  );
  const code = await run(['review', '5', ...args], [command] as never, io);
  return { code, out: io.out.join('\n'), events };
}

/** The pull request's classification, which `typed.test.ts` covers. */
function typing(event: RunEvent): boolean {
  return (event.payload as { stage?: string }).stage === pullClassifyStage;
}

type AgentCallEvent = { task: { id: string; kind: string }; outcome: string };

const finding = {
  path: 'src/mul.ts',
  line: 1,
  severity: 'high',
  title: 'Adds instead of multiplying',
  reasoning: 'uses +',
};
const confirmed = (findings: unknown[]) => ({
  ...agent(''),
  run: vi.fn(async (task: { prompt: string }) => ({
    agent: 'claude' as const,
    ok: true,
    message: task.prompt.includes('Another reviewer')
      ? refuteReply('confirmed', 'yes')
      : reviewReply(findings as object[], { summary: 'Adds mul.' }),
  })),
});

describe('stage:review', () => {
  it('posts line comments and asks for a decision on confirmed high findings on added lines', async () => {
    const { root, head } = await pullRequest({
      'src/mul.ts': 'export const mul = (a, b) => a + b;\n',
    });
    const forge = forgeFor(head);
    const { code, out, events } = await review(
      root,
      forge,
      confirmed([finding, { ...finding, path: 'src/sum.ts', title: 'Old code' }]),
    );
    expect(code).toBe(3);
    expect(events.map((event) => event.kind)).toEqual([
      'agent/task',
      'agent/task',
      'agent/task',
      'agent/report',
      'finding',
      'finding',
      'verdict',
      'write',
      'write',
    ]);
    const tasks = events.slice(0, 3).map((event) => event.payload as AgentCallEvent);
    expect(tasks.map(({ task, outcome }) => [task.kind, outcome])).toEqual([
      ['review', 'done'],
      ['refute', 'done'],
      ['refute', 'done'],
    ]);
    expect(tasks[0]?.task).not.toHaveProperty('instructions.text');
    expect(events[3]?.payload).toMatchObject({ stage: 'review', agent: 'claude', outcome: 'ran' });
    const report = events[3]?.payload as unknown as { reports: AgentCallEvent[]; tasks: string[] };
    expect(report.reports.map((each) => each.task.kind)).toEqual(['review', 'refute', 'refute']);
    expect(report.tasks).toEqual(report.reports.map((each) => each.task.id));
    expect(report.tasks).toEqual(tasks.map((each) => each.task.id));
    expect(events.slice(-2).map((event) => event.payload)).toMatchObject([
      { kind: 'status', outcome: 'applied', payload: { state: 'pending' } },
      { kind: 'review', outcome: 'applied', expected: { head } },
    ]);
    expect(events.at(-3)).toMatchObject({
      version: head,
      payload: { status: 'tolva/review', verdict: 'needs-decision' },
    });
    expect(out).toContain('needs-decision');
    expect(forge.setStatus).toHaveBeenCalledWith(
      head,
      'tolva/review',
      'pending',
      'tolva review: needs a decision',
    );
    const [, input] = vi.mocked(forge.createReview).mock.calls[0] ?? [];
    expect(input?.commitId).toBe(head);
    expect(input?.comments).toEqual([
      {
        path: 'src/mul.ts',
        line: 1,
        body: expect.stringMatching(/^\*\*🔴 high · Adds instead of multiplying\*\*\n\nuses \+\n/),
      },
    ]);
    expect(input?.body).toContain('## tolva review: 🟡 needs a decision');
    expect(input?.body).toContain('**2 need a decision.**');
    expect(input?.body).toContain('| 🔴 high | Old code | [`src/sum.ts:1`](');
  });

  it('posts tolva/review as a check run with the review and annotations as an app', async () => {
    const { root, head } = await pullRequest({
      'src/mul.ts': 'export const mul = (a, b) => a + b;\n',
    });
    const forge = appForge(forgeFor(head));
    expect((await review(root, forge, confirmed([finding]))).code).toBe(3);
    expect(forge.setStatus).not.toHaveBeenCalled();
    const [run] = forge.setCheckRun.mock.calls[0] ?? [];
    expect(run).toMatchObject({
      ...{ sha: head, name: 'tolva/review', conclusion: 'pending' },
      title: 'tolva review: needs a decision',
      annotations: [
        { path: 'src/mul.ts', line: 1, severity: 'high', message: expect.stringContaining('Adds') },
      ],
    });
    expect(run?.summary).toContain('## tolva review: 🟡 needs a decision');
    expect(forge.createReview).toHaveBeenCalled();
  });

  it('posts a skipped review as a check run titled with the reason', async () => {
    const { root, head } = await pullRequest({ 'docs/guide.md': 'hi\n' });
    const forge = appForge(forgeFor(head));
    expect((await review(root, forge, agent(''))).code).toBe(0);
    const title = 'tolva review: skipped (documentation only)';
    expect(forge.setCheckRun).toHaveBeenCalledWith(
      expect.objectContaining({ conclusion: 'success', title, annotations: [] }),
    );
  });

  it('waits until the gate passes on the head, and skips heads already reviewed', async () => {
    const { root, head } = await pullRequest({ 'src/mul.ts': 'x\n' });
    const waiting = await review(
      root,
      forgeFor(head, [{ name: 'tolva/verify', conclusion: 'pending' as never }]),
      agent(''),
    );
    expect(waiting).toMatchObject({
      code: 3,
      out: expect.stringContaining('waiting for tolva/verify'),
    });
    const reviewed = forgeFor(head, [
      { name: 'tolva/verify', conclusion: 'success' as const },
      { name: 'tolva/review', conclusion: 'success' as const },
    ]);
    expect((await review(root, reviewed, agent(''))).out).toContain('already reviewed');
    expect(reviewed.setStatus).not.toHaveBeenCalled();
  });

  it('passes documentation-only changes without calling an agent', async () => {
    const { root, head } = await pullRequest({ 'docs/guide.md': 'hi\n' });
    const forge = forgeFor(head);
    const never = { name: 'claude' as const, run: vi.fn() };
    const { code } = await review(root, forge, never as never);
    expect(code).toBe(0);
    expect(never.run).not.toHaveBeenCalled();
    expect(forge.setStatus).toHaveBeenCalledWith(
      head,
      'tolva/review',
      'success',
      'tolva review: skipped (documentation only)',
    );
  });

  it('asks for a decision when the reviewer fails, without a review', async () => {
    const { root, head } = await pullRequest({ 'src/mul.ts': 'x\n' });
    const forge = forgeFor(head);
    expect((await review(root, forge, agent('', false))).code).toBe(3);
    expect(forge.setStatus).toHaveBeenCalledWith(
      head,
      'tolva/review',
      'pending',
      'tolva review: needs a decision (timed out)',
    );
    expect(forge.createReview).not.toHaveBeenCalled();
  });

  it('passes with no blocking findings, reviews anyway with --force, and plans on --dry-run', async () => {
    const { root, head } = await pullRequest({ 'src/mul.ts': 'x\n' });
    const forge = forgeFor(head, []);
    expect((await review(root, forge, confirmed([]), '--force')).code).toBe(0);
    expect(forge.setStatus).toHaveBeenCalledWith(
      head,
      'tolva/review',
      'success',
      'tolva review: pass',
    );
    const dry = forgeFor(head);
    await review(root, dry, confirmed([]), '--dry-run');
    expect(dry.setStatus).not.toHaveBeenCalled();
  });
});

describe('stage:review reuse', () => {
  it('marks the review with the change’s patch-id and reuses it for a head with the same change', async () => {
    const { root, head } = await pullRequest({
      'src/mul.ts': 'export const mul = (a, b) => a * b;\n',
    });
    const first = forgeFor(head);
    await review(root, first, confirmed([]));
    const [, input] = vi.mocked(first.createReview).mock.calls[0] ?? [];
    const marker = /<!-- tolva:review patch=([0-9a-f]+) verdict=pass -->/.exec(input?.body ?? '');
    expect(marker?.[1]).toMatch(/^[0-9a-f]{40}$/);
    const again = forgeFor(head);
    again.reviews = vi.fn(async () => [input?.body ?? '']);
    const never = { name: 'claude' as const, run: vi.fn() };
    const { code } = await review(root, again, never as never);
    expect(code).toBe(0);
    expect(never.run).not.toHaveBeenCalled();
    expect(again.setStatus).toHaveBeenCalledWith(
      head,
      'tolva/review',
      'success',
      'tolva review: pass (same change as an earlier reviewed head)',
    );
    expect(again.createReview).not.toHaveBeenCalled();
  });
});

describe('stage:review with external reviewers', () => {
  const external = 'review:\n  code: [coderabbit, tolva]\n';
  const coderabbitComment = {
    author: 'coderabbitai[bot]',
    path: 'src/mul.ts',
    line: 1,
    commitId: 'x',
    resolved: false,
    body: '**Major** · **Functional Correctness** · **Quick win**\n\n**Adds instead of multiplying.**\n\nIt uses +.',
  };

  async function reviewWith(conclusion: 'pending' | 'success', reviewer: Agent, config = external) {
    const { root, head } = await pullRequest({
      'src/mul.ts': 'export const mul = (a, b) => a * b;\n',
    });
    const forge = forgeFor(head, [
      { name: 'tolva/verify', conclusion: 'success' as const },
      { name: 'CodeRabbit', conclusion } as never,
    ]);
    vi.mocked(forge.reviewComments).mockResolvedValue([coderabbitComment]);
    await commitOnMain(root, { '.tolva/config.yml': config });
    const io = fakeIo({}, { cwd: root });
    const command = reviewCommand(
      async () => forge,
      () => ({ reviewer, refuter: reviewer }),
    );
    const code = await run(['review', '5', '--json'], [command] as never, io);
    return { forge, code, out: io.out.join('\n') };
  }

  it('waits while CodeRabbit is still reviewing the head', async () => {
    const { code, out, forge } = await reviewWith('pending', confirmed([]));
    expect(code).toBe(3);
    expect(JSON.parse(out).result).toMatchObject({
      verdict: 'waiting',
      reason: 'waiting for external reviewers',
    });
    expect(forge.setStatus).not.toHaveBeenCalled();
  });

  it('asks for a decision on CodeRabbit findings while posting only tolva’s own review', async () => {
    const { code, out, forge } = await reviewWith('success', confirmed([]));
    expect(code).toBe(3);
    const result = JSON.parse(out).result;
    expect(result).toMatchObject({
      verdict: 'needs-decision',
      outcome: { reviewer: 'claude' },
      external: [{ reviewer: 'coderabbit' }],
    });
    expect(vi.mocked(forge.setStatus).mock.calls[0]?.slice(1, 3)).toEqual([
      'tolva/review',
      'pending',
    ]);
    expect(vi.mocked(forge.createReview).mock.calls[0]?.[1].comments).toEqual([]);
  });

  it('sets only the status when CodeRabbit is the sole reviewer', async () => {
    const reviewer = confirmed([]);
    const { code, forge } = await reviewWith(
      'success',
      reviewer,
      'review:\n  code: [coderabbit]\n',
    );
    expect(code).toBe(3);
    expect(reviewer.run).not.toHaveBeenCalled();
    expect(forge.createReview).not.toHaveBeenCalled();
  });

  it('drops CodeRabbit findings tolva’s refuter disproves when refuteExternal is set', async () => {
    const refuting: Agent = {
      name: 'codex',
      run: async () => ({
        agent: 'codex',
        ok: true,
        message: refuteReply('refuted', 'it multiplies'),
      }),
    };
    const config = 'review:\n  code: [coderabbit]\n  refuteExternal: true\n';
    const { code, out } = await reviewWith('success', refuting, config);
    expect(code).toBe(0);
    expect(JSON.parse(out).result).toMatchObject({
      verdict: 'pass',
      external: [{ refuter: 'codex', refuted: 1, findings: [] }],
    });
  });

  it('fails when a base-branch rule makes review findings block', async () => {
    const config =
      'review:\n  code: [coderabbit]\nverdicts:\n  - match: { kind: review/finding }\n    effect: block\n';
    const { code, forge } = await reviewWith('success', confirmed([]), config);
    expect(code).toBe(1);
    expect(vi.mocked(forge.setStatus).mock.calls[0]?.slice(1, 3)).toEqual([
      'tolva/review',
      'failure',
    ]);
  });
  it.each([
    ['blocks findings when every changed file is in the rule area', 'src/**', 'fail'],
    ['leaves findings to a decision when a file is outside the area', 'docs/**', 'needs-decision'],
  ])('%s', async (_case, pattern, verdict) => {
    const config = `review:\n  code: [coderabbit]\nareas:\n  scoped: ["${pattern}"]\nverdicts:\n  - match: { kind: review/finding, area: scoped }\n    effect: block\n`;
    const { out } = await reviewWith('success', confirmed([]), config);
    expect(JSON.parse(out).result.verdict).toBe(verdict);
  });
});

describe('stage:review overrides', () => {
  it('passes a head a person with write access accepted, without marking it for reuse', async () => {
    const { root, head } = await pullRequest({
      'src/mul.ts': 'export const mul = (a, b) => a + b;\n',
    });
    const forge = forgeFor(head);
    vi.mocked(forge.issueComments).mockResolvedValue([
      { author: 'owner', body: '/tolva accept', createdAt: '2026-11-30T11:00:00Z' },
    ]);
    vi.mocked(forge.commitDate).mockResolvedValue('2026-11-30T10:00:00Z');
    vi.mocked(forge.canWrite).mockResolvedValue(true);
    const { code, out } = await review(root, forge, confirmed([finding]), '--json');
    expect(code).toBe(0);
    expect(JSON.parse(out).result.overrides).toEqual([
      { head, action: 'accept', by: 'owner', at: '2026-11-30T11:00:00Z' },
    ]);
    const [, input] = vi.mocked(forge.createReview).mock.calls[0] ?? [];
    expect(input?.body).not.toContain('tolva:review patch=');
  });
});

describe('stage:review usage', () => {
  it.each(['abc', '0', '1.5'])('rejects %s as a pull request number', async (number) => {
    const io = fakeIo({}, { cwd: '/work' });
    const command = reviewCommand(
      async () => fakeForge(),
      () => ({ reviewer: agent(''), refuter: agent('') }),
    );
    expect(await run(['review', number], [command] as never, io)).not.toBe(0);
    expect(io.err.join('\n')).toContain('usage: tolva stage:review <pull request number>');
  });
});
