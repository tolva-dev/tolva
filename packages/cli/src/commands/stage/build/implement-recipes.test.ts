import type { RunEvent } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { editingAgent, editReply, type EditStep } from '../../../runtime/edits/edits.fixtures.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { approvedBody, items, untyped } from './build.fixtures.ts';
import { buildCommand } from './index.ts';
import { planDraft } from './plan-issues.ts';
import type { PlanItem } from './plan-summary.ts';

// The tests fail while a test file says BUG and src/csv.ts is not fixed.
const test = 'if grep -q BUG src/*.test.ts; then grep -q fixed src/csv.ts; fi';
const files = {
  '.tolva/config.yml': `revise:\n  test: '${test}'\n`,
  'src/csv.ts': 'export const csv = 1;\n',
  'src/csv.test.ts': 'expect(csv).toBe(1);\n',
};

const [csv] = items as [PlanItem];

function planned(item: PlanItem = csv, labels: string[] = []): Issue {
  const draft = planDraft(5, { revision: 'r1', item }, new Map());
  const body = `${draft.body}\n\n<!-- tolva:fingerprint ${draft.fingerprint} -->\n<!-- tolva:own -->`;
  const all = [...draft.labels, ...labels];
  return { number: 21, url: 'u/21', title: item.title, body, labels: all, state: 'open' };
}

const idea = { number: 5, url: 'u/5', title: 'Export orders', body: approvedBody(), labels: [] };

function forgeWith(issue: Issue, comments: { author: string; body: string }[] = []) {
  return fakeForge({
    labeledIssues: vi.fn(async () => [issue]),
    issue: vi.fn(async (number: number) =>
      number === 5
        ? { ...idea, labels: ['tolva:planned'], state: 'open' as const, pull: false }
        : { ...issue, pull: false },
    ),
    issueComments: vi.fn(async () =>
      comments.map((comment) => ({ ...comment, createdAt: '2026-12-01T00:00:00Z' })),
    ),
    canWrite: vi.fn(async (author: string) => author === 'owner'),
    createPullRequest: vi.fn(async () => ({ number: 30, url: 'pull/30' })),
  });
}

const reproduces: EditStep = {
  files: { 'src/quote.test.ts': 'BUG: quotes commas\n' },
  reply: JSON.stringify({
    ...JSON.parse(editReply('implement-plan')),
    summary: 'reproduced',
    result: { tests: [{ path: 'src/quote.test.ts', name: 'quotes commas' }], cause: 'no quoting' },
  }),
};
const fixes: EditStep = {
  files: { 'src/csv.ts': 'export const csv = 1; // fixed\n' },
  reply: editReply('implement-plan'),
};

describe('stage:build --implement by work type', () => {
  it('runs the bugfix recipe on an issue labeled as a bug: reproduce, fix, red-green', async () => {
    const forge = forgeWith(planned(csv, ['bug']));
    const agent = editingAgent([reproduces, fixes]);
    const { result, events } = await implement(forge, agent);
    expect(result.implemented).toMatchObject([
      { issue: 21, outcome: 'opened', workType: 'bug-fix', recipe: 'bugfix' },
    ]);
    expect(agent.prompts.map((p) => p.mode)).toEqual(['write', 'write']);
    expect(`${agent.prompts[0]?.system}${agent.prompts[0]?.prompt}`).toContain(
      'This work is a bug fix.',
    );
    const body = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body ?? '';
    expect(body).toContain(
      '**Work type** `bug-fix` (rule: rule bug-label), done by the `bugfix` recipe.',
    );
    expect(classified(events)).toMatchObject([
      { workType: 'bug-fix', source: 'rule', recipe: 'bugfix' },
    ]);
    expect(body).toContain('<!-- tolva:work-type bug-fix -->');
    expect(body).toContain('**Recipe evidence**');
    expect(body).toContain(
      '| `red-green` | ✅ passed | red-green: fails on the base, passes on the head (`src/quote.test.ts`) |',
    );
    const recorded = events.find((event) => event.kind === 'recipe/result');
    expect(recorded).toMatchObject({
      subject: { kind: 'pull', number: 30 },
      payload: { recipe: 'bugfix', test, calls: 'issue/21' },
    });
  });

  it('stops at the red-green gate when the reproduction passes on the base', async () => {
    const forge = forgeWith(planned(csv, ['bug']));
    const passing = { ...reproduces, files: { 'src/quote.test.ts': 'quotes commas\n' } };
    const { result, events } = await implement(forge, editingAgent([passing, fixes]));
    expect(result.implemented).toMatchObject([
      { outcome: 'rejected', reason: expect.stringContaining('bugfix stopped at red-green') },
    ]);
    expect(forge.createPullRequest).not.toHaveBeenCalled();
    const recorded = events.find((event) => event.kind === 'recipe/result');
    expect(recorded).toMatchObject({
      subject: { kind: 'issue', number: 21 },
      version: expect.stringMatching(/^[0-9a-f]{40}$/),
      payload: {
        recipe: 'bugfix',
        steps: expect.arrayContaining([
          expect.objectContaining({ step: 'red-green', status: 'failed' }),
        ]),
      },
    });
  });

  it('takes a person’s /tolva type answer over the plan and runs that recipe', async () => {
    const forge = forgeWith(planned(), [
      { author: 'stranger', body: '/tolva type bug-fix' },
      { author: 'owner', body: '/tolva type refactor' },
    ]);
    const { result, events } = await implement(forge, editingAgent([fixes]));
    expect(result.implemented).toMatchObject([{ outcome: 'opened', recipe: 'refactor' }]);
    expect(classified(events)).toMatchObject([{ source: 'override', reason: '@owner answered' }]);
  });

  it('asks a bounded classify-work call for a planned issue its plan did not type', async () => {
    const forge = forgeWith(planned(untyped(csv)));
    const judged = JSON.stringify({
      ...JSON.parse(editReply('implement-plan')),
      result: { workType: 'refactor', reason: 'it only moves code' },
    });
    const agent = editingAgent([{ reply: judged }, fixes]);
    const { result, events } = await implement(forge, agent);
    expect(result.implemented).toMatchObject([{ workType: 'refactor', recipe: 'refactor' }]);
    expect(agent.prompts[0]?.mode).toBe('read');
    expect(classified(events)).toMatchObject([
      { source: 'judgment', reason: 'it only moves code' },
    ]);
  });

  it('sends the idea back to planning when the change goes over the item’s diff budget', async () => {
    const forge = forgeWith(planned({ ...csv, diffBudget: 2 }));
    const big = { files: { 'src/csv.ts': 'a\nb\nc\nd\n' }, reply: editReply('implement-plan') };
    const { result } = await implement(forge, editingAgent([big]));
    expect(result.implemented).toMatchObject([
      { outcome: 'replan', reason: 'changed 5 lines of code, over its diff budget of 2' },
    ]);
    expect(forge.createPullRequest).not.toHaveBeenCalled();
    expect(vi.mocked(forge.comment).mock.calls[0]?.[1]).toContain('over its diff budget of 2');
    expect(forge.addLabels).toHaveBeenCalledWith(21, ['tolva:replan'], 'issue');
    expect(forge.removeLabel).toHaveBeenCalledWith(5, 'tolva:planned', 'issue');
  });

  it('holds the change to the lower diffLines of its work type’s settings', async () => {
    const forge = forgeWith(planned());
    const big = { files: { 'src/csv.ts': 'a\nb\nc\nd\n' }, reply: editReply('implement-plan') };
    const config = 'recipes:\n  feature-slice:\n    diffLines: 3\n';
    const { result } = await implement(forge, editingAgent([big]), config);
    expect(result.implemented).toMatchObject([
      { outcome: 'replan', reason: 'changed 5 lines of code, over its diff budget of 3' },
    ]);
  });
});

const classified = (events: RunEvent[]) =>
  events.filter((event) => event.kind === 'work/classified').map((event) => event.payload);

async function implement(
  forge: ReturnType<typeof fakeForge>,
  agent: ReturnType<typeof editingAgent>,
  config = '',
) {
  const yml = `${files['.tolva/config.yml']}${config}`;
  const { root } = await repositoryWithRemote({ ...files, '.tolva/config.yml': yml });
  const events: RunEvent[] = [];
  const io = fakeIo({}, { cwd: root, events: (event) => events.push(event), history: () => [] });
  const command = buildCommand(async () => forge, (() => ({ reviewer: agent })) as never);
  await run(['stage:build', '--implement', '--json'], [command] as never, io);
  return { result: JSON.parse(io.out.join('\n')).result, events };
}
