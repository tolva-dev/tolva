import type { Agent } from '@tolva/agents';
import type { RunEvent } from '@tolva/core';
import type { Issue, OpenPullRequest } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { editingAgent, editReply, type EditStep } from '../../../runtime/edits/edits.fixtures.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { approvedBody, items } from './build.fixtures.ts';
import { implementationsDue } from './implement-due.ts';
import { buildCommand } from './index.ts';
import { planDraft } from './plan-issues.ts';

const files = {
  '.tolva/config.yml': 'revise:\n  test: test ! -f BROKEN\n',
  '.tolva/features/order-export.md':
    '---\nid: order-export\nstatus: goal\n---\n# Export orders\n\n## Claims\n\n- exports CSV\n',
  '.tolva/features/order-export.cases.yml': '- claim: exports CSV\n  run: node src/csv.ts\n',
  'src/csv.ts': 'export const csv = 1;\n',
  'src/csv.test.ts': 'expect(csv).toBe(1);\n',
};

const [csv, cancel] = items as [(typeof items)[0], (typeof items)[0]];

function planned(number: number, item = csv, state: Issue['state'] = 'open', known = {}): Issue {
  const draft = planDraft(5, { revision: 'r1', item }, new Map(Object.entries(known)));
  const body = `${draft.body}\n\n<!-- tolva:fingerprint ${draft.fingerprint} -->\n<!-- tolva:own -->`;
  return { number, url: `u/${number}`, title: item.title, body, labels: draft.labels, state };
}

const idea = { number: 5, url: 'u/5', title: 'Export orders', body: approvedBody(), labels: [] };

function forgeWith(labeled: Issue[], open: OpenPullRequest[] = []) {
  return fakeForge({
    labeledIssues: vi.fn(async () => labeled),
    openPullRequests: vi.fn(async () => open),
    issue: vi.fn(async (number: number) =>
      number === 5
        ? { ...idea, state: 'open' as const, pull: false }
        : { ...(labeled.find((each) => each.number === number) as Issue), pull: false },
    ),
    createPullRequest: vi.fn(async () => ({ number: 30, url: 'pull/30' })),
  });
}

const implemented = (fields = {}) => editReply('implement-plan', 'done', fields);
const evidence = {
  claims: [{ feature: 'order-export', claim: 'exports CSV', evidence: 'csv.test.ts' }],
};
const writesCsv: EditStep = {
  files: { 'src/csv.ts': 'export const csv = "a,b";\n' },
  reply: implemented({ result: evidence, changes: [{ path: 'src/csv.ts', why: 'CSV' }] }),
};

describe('stage:build --implement', () => {
  it('implements the ready planned issue and opens its pull request', async () => {
    const forge = forgeWith([planned(21), planned(22, cancel, 'open', { 'csv-writer': 21 })]);
    const agent = editingAgent([writesCsv]);
    const { result, events, git } = await implement(forge, agent);
    expect(result.implemented).toEqual([
      {
        ...{ issue: 21, idea: 5, key: 'csv-writer', outcome: 'opened', pull: 30, url: 'pull/30' },
        ...{ workType: 'feature-slice', recipe: 'implement' },
      },
    ]);
    expect(agent.prompts).toHaveLength(1);
    expect(agent.prompts[0]).toMatchObject({ mode: 'write' });
    const prompt = agent.prompts[0]?.prompt ?? '';
    expect(prompt).toContain('- order-export: exports CSV');
    expect(prompt).toContain('Goal: Export orders.');
    expect(prompt).toContain('order-export (goal): Export orders');
    expect(prompt).toContain('export const csv = 1;');
    expect(git('show', 'origin/tolva/build/5-csv-writer:src/csv.ts')).toBe(
      'export const csv = "a,b";',
    );
    const opened = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0];
    expect(opened).toMatchObject({
      head: 'tolva/build/5-csv-writer',
      title: 'feat: add a CSV writer',
    });
    expect(opened?.body).toContain('Closes #21\nRefs #5');
    expect(opened?.body).toContain('  - Evidence: csv.test.ts');
    expect(opened?.body).toContain('`.tolva/features/order-export.cases.yml`, run by Verify');
    expect(opened?.body).toContain('`test ! -f BROKEN` passes');
    expect(opened?.body).toContain('**Agent** (`implement-plan`, done)');
    expect(reports(events)).toMatchObject([{ stage: 'build-implement', checks: 'passed' }]);
  });

  it('runs the agent and guidance the recipe settings of the work type name', async () => {
    const agent = editingAgent([writesCsv]);
    const reviewer = editingAgent([]);
    const config = [
      files['.tolva/config.yml'],
      'recipes:',
      '  feature-slice:',
      '    guidance: .tolva/recipes/slice.md',
      '    agents: { implement-plan: { agent: codex } }',
    ].join('\n');
    const setup = {
      files: { '.tolva/config.yml': config, '.tolva/recipes/slice.md': 'Keep slices thin.' },
      picked: {
        chosen: ({ agent: id }: { agent?: string }) => (id === 'codex' ? agent : undefined),
      },
    };
    const { result } = await implement(forgeWith([planned(21)]), reviewer, [], [], setup);
    expect(result.implemented).toMatchObject([{ issue: 21, outcome: 'opened' }]);
    expect(reviewer.prompts).toHaveLength(0);
    const { system = '', prompt } = agent.prompts[0] ?? {};
    expect(`${system}${prompt}`).toContain(
      'For feature-slice work (.tolva/recipes/slice.md):\nKeep slices thin.',
    );
  });

  it('waits while the build WIP is full', async () => {
    const other = { number: 29, headRef: 'tolva/build/5-other', headSha: 'h', draft: false };
    const forge = forgeWith([planned(21)], [{ ...other, headRepo: 'o/r' }]);
    const agent = editingAgent([writesCsv]);
    const { result } = await implement(forge, agent);
    expect(result.implemented).toMatchObject([
      {
        issue: 21,
        outcome: 'waiting',
        reason: '1 of 1 build implementation pull requests are open',
      },
    ]);
    expect(agent.prompts).toHaveLength(0);
    expect(await implementationsDue(forge)).toBe(0);
    expect(await implementationsDue(forge, 2)).toBe(1);
  });

  it('counts no fork pull request named like an implementation toward the WIP', async () => {
    const other = { number: 29, headRef: 'tolva/build/5-other', headSha: 'h', draft: false };
    const forge = forgeWith([planned(21)], [{ ...other, headRepo: 'fork/r' }]);
    expect(await implementationsDue(forge)).toBe(1);
  });

  it('comments on the planned issue when the agent is blocked, and waits for it to change', async () => {
    const forge = forgeWith([planned(21)]);
    const blocker = { kind: 'decision' as const, detail: 'Which delimiter?' };
    const agent = editingAgent([
      { reply: editReply('implement-plan', 'blocked', { blockers: [blocker] }) },
    ]);
    const first = await implement(forge, agent);
    expect(first.result.implemented).toMatchObject([{ issue: 21, outcome: 'blocked' }]);
    const [number, body] = vi.mocked(forge.comment).mock.calls[0] ?? [];
    expect(number).toBe(21);
    expect(body).toContain('- decision: Which delimiter?');
    const again = await implement(forge, agent, [], first.events);
    expect(again.result.implemented).toMatchObject([
      { issue: 21, outcome: 'skipped', reason: expect.stringContaining('(blocked)') },
    ]);
    expect(agent.prompts).toHaveLength(1);
  });

  it.each([
    ['weakens tests', { 'src/csv.test.ts': '\n' }, 'refused', 'weakens tests'],
    ['breaks the tests', { BROKEN: 'x' }, 'rejected', 'the tests fail'],
  ])('opens nothing when the change %s', async (_name, changed, outcome, reason) => {
    const forge = forgeWith([planned(21)]);
    const agent = editingAgent([{ files: changed, reply: implemented() }]);
    const { result } = await implement(forge, agent);
    expect(result.implemented).toMatchObject([
      { issue: 21, outcome, reason: expect.stringContaining(reason) },
    ]);
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('records a declined call without writing', async () => {
    const forge = forgeWith([planned(21)]);
    const agent = editingAgent([{ reply: editReply('implement-plan', 'declined') }]);
    const { result, events } = await implement(forge, agent);
    expect(result.implemented).toMatchObject([{ issue: 21, outcome: 'declined' }]);
    expect(forge.comment).not.toHaveBeenCalled();
    expect(reports(events)).toMatchObject([{ reports: [{ status: 'declined' }] }]);
  });

  it('plans the pull request without calling the agent on --dry-run', async () => {
    const forge = forgeWith([planned(21)]);
    const agent = editingAgent([writesCsv]);
    const { result, effects } = await implement(forge, agent, ['--dry-run']);
    expect(result.implemented).toMatchObject([{ issue: 21, outcome: 'planned' }]);
    expect(effects).toEqual([
      { kind: 'push', target: 'tolva/build/5-csv-writer', applied: false },
      { kind: 'pull-request', target: 'tolva/build/5-csv-writer', applied: false },
    ]);
    expect(agent.prompts).toHaveLength(0);
  });

  it("posts the agent's comment intents on the pull request it opened", async () => {
    const forge = forgeWith([planned(21)]);
    const intents = [{ kind: 'comment' as const, body: 'Delimiter is configurable later.' }];
    const changes = [{ path: 'src/csv.ts', why: 'CSV' }];
    const reply = implemented({ result: evidence, intents, changes });
    const agent = editingAgent([{ ...writesCsv, reply }]);
    const { result } = await implement(forge, agent);
    expect(result.implemented).toMatchObject([{ issue: 21, outcome: 'opened', pull: 30 }]);
    expect(vi.mocked(forge.comment).mock.calls).toEqual([
      [30, expect.stringContaining('Delimiter is configurable later.'), 'pull'],
    ]);
  });

  it('holds the pull request when a hold lands while the agent works', async () => {
    const forge = forgeWith([planned(21)]);
    const agent = editingAgent([writesCsv]);
    vi.mocked(forge.hold).mockImplementation(async () =>
      agent.prompts.length > 0 ? 7 : undefined,
    );
    const { result } = await implement(forge, agent);
    expect(result.implemented).toMatchObject([
      { issue: 21, outcome: 'held', reason: 'held by #7 (tolva:hold)' },
    ]);
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('stops while the repository is held', async () => {
    const forge = forgeWith([planned(21)]);
    vi.mocked(forge.hold).mockResolvedValue(7);
    const { code, result } = await implement(forge, editingAgent([writesCsv]));
    expect(code).toBe(3);
    expect(result.held).toBe('held by #7 (tolva:hold)');
  });
});

const reports = (events: RunEvent[]) =>
  events.filter((event) => event.kind === 'agent/report').map((event) => event.payload);

async function implement(
  forge: ReturnType<typeof fakeForge>,
  agent: Agent,
  argv: string[] = [],
  history: RunEvent[] = [],
  setup: { files?: Record<string, string>; picked?: object } = {},
) {
  const { root, git } = await repositoryWithRemote({ ...files, ...setup.files });
  const events: RunEvent[] = [];
  const io = fakeIo(
    {},
    { cwd: root, events: (event) => events.push(event), history: () => [...history] },
  );
  const picked = { reviewer: agent, ...setup.picked };
  const command = buildCommand(async () => forge, (() => picked) as never);
  const code = await run(['stage:build', '--implement', '--json', ...argv], [command] as never, io);
  const envelope = JSON.parse(io.out.join('\n'));
  return { code, result: envelope.result, effects: envelope.effects, events, git };
}
