import type { Agent } from '@tolva/agents';
import type { RunEvent } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import type { AgentChoice } from '../../../runtime/agents.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { fakeForge, pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import type { RecipeSettings } from '../../../runtime/recipes/settings.ts';
import { reviewCommand } from './index.ts';
import { reviewReply } from './review.fixtures.ts';
import { callsModel, panelOf, typedAgents } from './typed.ts';

const settings = (fields: Partial<RecipeSettings>): RecipeSettings => ({
  workType: 'bug-fix',
  agents: {},
  attempts: {},
  budget: {},
  ...fields,
});
const members = [{ agent: 'claude' }, { agent: 'codex' }];
const named = (name: string): Agent => ({ name, run: vi.fn() });

describe('panelOf', () => {
  it.each<[string, Partial<RecipeSettings>, AgentChoice[] | undefined]>([
    ['none without a panel', { attempts: { review: { strategy: 'retry', times: 1 } } }, undefined],
    ['the review kind’s panel', { attempts: { review: { strategy: 'panel', members } } }, members],
    ['the refute kind’s panel', { attempts: { refute: { strategy: 'panel', members } } }, members],
  ])('takes %s', (_, fields, expected) => {
    expect(panelOf(settings(fields))).toEqual(expected);
  });
});

describe('typedAgents', () => {
  it('gives the review and refute kinds the agents the work type names', () => {
    const chosen = (choice: AgentChoice) => named(`${choice.agent}:${choice.model ?? ''}`);
    const picker = () => ({ reviewer: named('a'), refuter: named('b'), chosen });
    const agents = { review: { agent: 'codex' }, refute: { agent: 'claude', model: 'opus' } };
    const picked = typedAgents(picker, settings({ agents }), 'review')({} as never);
    expect([picked.reviewer.name, picked.refuter.name]).toEqual(['codex:', 'claude:opus']);
    const plain = typedAgents(picker, undefined, 'review')({} as never);
    expect([plain.reviewer.name, plain.refuter.name]).toEqual(['a', 'b']);
  });
});

describe('callsModel', () => {
  it.each([
    ['tolva’s own review', {}, 'human', true],
    ['only external reviewers', { code: ['coderabbit'] }, 'human', false],
    ['refuting external reviews', { code: ['coderabbit'], refuteExternal: true }, 'human', true],
    ['a dependency review', { code: ['coderabbit'] }, 'dependency', true],
  ] as const)('is %s', (_, review, origin, expected) => {
    expect(callsModel({ config: { repo: { review } } } as never, origin)).toBe(expected);
  });
});

describe('stage:review work types', () => {
  it('reviews a labeled pull request with its work type’s guidance and shows the type', async () => {
    const repo = await repositoryWithRemote({ 'src/sum.ts': 'export const sum = 1;\n' });
    repo.git('switch', '-q', '-c', 'feature');
    await writeFiles(repo.root, { 'src/mul.ts': 'export const mul = 2;\n' });
    repo.git('add', '.');
    repo.git('commit', '-qm', 'change');
    repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
    const head = repo.git('rev-parse', 'HEAD');
    repo.git('switch', '-q', 'main');
    const details = { headSha: head, headRef: 'feature', author: 'someone', labels: ['bug'] };
    const forge = fakeForge({
      pullRequest: vi.fn(async () => pullDetails(details)),
      checks: vi.fn(async () => [{ name: 'tolva/verify', conclusion: 'success' as const }]),
    });
    const message = reviewReply([], { summary: 'Fine.' });
    const reviewer = {
      name: 'claude',
      run: vi.fn(async () => ({ agent: 'claude', ok: true, message })),
    };
    const events: RunEvent[] = [];
    const io = fakeIo({}, { cwd: repo.root, events: (event) => events.push(event) });
    const command = reviewCommand(
      async () => forge,
      () => ({ reviewer, refuter: reviewer }) as never,
    );
    await run(['review', '5', '--json'], [command] as never, io);
    const [request] = reviewer.run.mock.calls[0] as unknown as [{ prompt: string }];
    expect(request.prompt).toContain('This work is a bug fix.');
    expect(JSON.parse(io.out.join('\n')).result.typed.classification).toMatchObject({
      workType: 'bug-fix',
      source: 'rule',
    });
    const body = vi.mocked(forge.createReview).mock.calls[0]?.[1] as { body: string } | undefined;
    expect(body?.body).toContain('**Work type** `bug-fix` (rule: rule bug-label)');
    expect(events.find((event) => event.kind === 'work/classified')).toMatchObject({
      subject: { kind: 'pull', number: 5 },
      version: head,
    });
  });
});

describe('stage:review fork pull requests', () => {
  const body = '<!-- tolva:work-type bug-fix -->';

  it.each([
    ['tolva/build/x', 'o/r', { workType: 'bug-fix', source: 'plan' }],
    ['tolva/build/x', 'fork/r', undefined],
    ['tolva/features/x', 'fork/r', undefined],
    ['tolva/improve/x', 'fork/r', undefined],
    ['tolva/claim-cases-x', 'fork/r', undefined],
  ])('reads the work-type marker of %s from %s only on tolva’s own branch', async (...each) => {
    const [headRef, headRepo, expected] = each;
    const typed = await reviewedType({ headRef, headRepo, body, author: 'someone' });
    expect(typed?.classification).toEqual(expected && expect.objectContaining(expected));
  });
});

async function reviewedType(details: Parameters<typeof pullDetails>[0]) {
  const repo = await repositoryWithRemote({ 'src/sum.ts': 'export const sum = 1;\n' });
  repo.git('switch', '-q', '-c', 'feature');
  await writeFiles(repo.root, { 'src/mul.ts': 'export const mul = 2;\n' });
  repo.git('add', '.');
  repo.git('commit', '-qm', 'change');
  repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
  const head = repo.git('rev-parse', 'HEAD');
  repo.git('switch', '-q', 'main');
  const forge = fakeForge({
    pullRequest: vi.fn(async () => pullDetails({ ...details, headSha: head })),
    checks: vi.fn(async () => [{ name: 'tolva/verify', conclusion: 'success' as const }]),
  });
  const message = reviewReply([], { summary: 'Fine.' });
  const reviewer = {
    name: 'claude',
    run: vi.fn(async () => ({ agent: 'claude', ok: true, message })),
  };
  const io = fakeIo({}, { cwd: repo.root });
  const command = reviewCommand(
    async () => forge,
    () => ({ reviewer, refuter: reviewer }) as never,
  );
  await run(['review', '5', '--json'], [command] as never, io);
  return JSON.parse(io.out.join('\n')).result.typed;
}
