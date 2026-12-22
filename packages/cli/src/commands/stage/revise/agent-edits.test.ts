import type { RunEvent } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { editReply, editingAgent, type EditStep } from '@tolva/runtime/edits/edits.fixtures.ts';
import { branch, repository, revise } from './revise.fixtures.ts';

const config = 'revise:\n  test: "grep -q fixed a.txt"\n';
const repair = (status: Parameters<typeof editReply>[1] = 'done', fields = {}) =>
  editReply('repair-tests', status, fields);
const fixes = (fields = {}): EditStep => ({
  files: { 'a.txt': 'fixed\n' },
  reply: repair('done', fields),
});

const broken = () => repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'broken\n' }, undefined, config);
const conflicting = () =>
  repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'branch\n' }, { 'a.txt': 'main\n' }, config);

const reports = (events: RunEvent[]) =>
  events.filter((event) => event.kind === 'agent/report').map((event) => event.payload);
const comments = (forge: Awaited<ReturnType<typeof revise>>['forge']) =>
  vi.mocked(forge.comment).mock.calls.map(([, body]) => body);

describe('stage:revise repair-tests', () => {
  it('pushes once the tests pass and reports the agent’s summary and changes', async () => {
    const { root, head, git } = await broken();
    const changes = [{ path: 'b.txt', why: 'not touched' }];
    const agent = editingAgent([fixes({ changes })]);
    const { out, forge, events } = await revise(root, head, {}, { agent });
    expect(out).toContain('push (applied fixes)');
    expect(agent.prompts[0]).toMatchObject({ mode: 'write', schema: { type: 'object' } });
    expect(agent.prompts[0]?.prompt).toContain(`Head: ${head}`);
    git('fetch', '-q', 'origin');
    expect(git('show', `origin/${branch}:a.txt`)).toBe('fixed');
    const [comment] = comments(forge);
    expect(comment).toContain('**Agent** (`repair-tests`, done): repair-tests done');
    expect(comment).toContain('Changed but not listed by the agent: `a.txt`');
    expect(comment).toContain('Listed by the agent but unchanged: `b.txt`');
    expect(events.find((event) => event.kind === 'agent/report')).toMatchObject({
      subject: { kind: 'pull', number: 5 },
      version: head,
      payload: { stage: 'revise', reports: [{ status: 'done' }], checks: 'passed' },
    });
  });

  it('asks again in the same session when the tests still fail, then gives up', async () => {
    const { root, head } = await broken();
    const agent = editingAgent([{ reply: repair() }]);
    const { out, events } = await revise(root, head, {}, { agent });
    expect(out).toContain('unfixed (the tests still fail after the agent’s change)');
    expect(agent.prompts[1]).toMatchObject({ session: 's-1' });
    expect(agent.prompts[1]?.prompt).toContain('Test output:');
    expect(reports(events).map((report) => report.checks)).toEqual(['failed', 'failed']);
  });

  it('keeps a partial repair that passes after asking again', async () => {
    const { root, head } = await broken();
    const agent = editingAgent([{ reply: repair('partial') }, fixes()]);
    const { out, events } = await revise(root, head, {}, { agent });
    expect(out).toContain('push (applied fixes)');
    expect(agent.prompts[1]?.prompt).toContain('left to do');
    expect(reports(events).map((report) => report.reports?.[0]?.status)).toEqual([
      'partial',
      'done',
    ]);
  });

  it('refuses a repair that weakens tests without asking again, and needs an agent', async () => {
    const weakening = editingAgent([
      { files: { 'a.txt': 'fixed\n', 'a.test.ts': '' }, reply: repair() },
    ]);
    const other = await repository(
      { 'a.txt': 'ok\n', 'a.test.ts': 'expect(a).toBe(1);\n' },
      { 'a.txt': 'broken\n' },
      undefined,
      config,
    );
    const refused = await revise(other.root, other.head, {}, { agent: weakening });
    expect(refused.out).toContain('refused a change that weakens tests');
    expect(weakening.prompts).toHaveLength(1);
    const { root, head } = await broken();
    expect((await revise(root, head, {}, {})).out).toContain('no agent is available');
  });

  it('hands a blocked repair to a person without pushing or spending an attempt', async () => {
    const { root, head, git } = await broken();
    const base = git('rev-parse', 'origin/main');
    const blockers = [{ kind: 'decision', detail: 'Round per line or per order?' }];
    const agent = editingAgent([{ reply: repair('blocked', { blockers }) }]);
    const { code, out, forge, events } = await revise(root, head, {}, { agent });
    expect(code).toBe(3);
    expect(out).toContain('blocked (the agent is blocked: repair-tests blocked');
    expect(agent.prompts).toHaveLength(1);
    expect(forge.addLabels).toHaveBeenCalledWith(5, ['tolva:needs-human'], 'pull');
    const [comment] = comments(forge);
    expect(comment).toContain('- decision: Round per line or per order?');
    expect(comment).toContain(`<!-- tolva:revise-blocked ${head} base=${base} -->`);
    expect(comment).not.toContain(`<!-- tolva:revise ${head}`);
    expect(reports(events)).toMatchObject([
      { reports: [{ status: 'blocked', blockers }], checks: 'not-run' },
    ]);
    const again = await revise(root, head, {}, { agent, comments: [comment ?? ''] });
    expect(again.out).toContain('the agent is blocked on this head');
  });

  it('stops on a declined repair and records the reason', async () => {
    const { root, head } = await broken();
    const reply = repair('declined', { summary: 'The test asserts a bug.' });
    const { out, forge, events } = await revise(
      root,
      head,
      {},
      { agent: editingAgent([{ reply }]) },
    );
    expect(out).toContain('declined (the agent declined: The test asserts a bug.)');
    expect(forge.addLabels).not.toHaveBeenCalled();
    expect(reports(events)).toMatchObject([
      { reports: [{ status: 'declined', summary: 'The test asserts a bug.' }] },
    ]);
  });

  it('posts comment intents through the writer and drops the ones the kind does not allow', async () => {
    const { root, head } = await broken();
    const intents = [
      { kind: 'comment', body: 'The fixture was stale.' },
      { kind: 'suppress', fingerprint: 'f1', reason: 'noise' },
      { kind: 'decision', question: 'Keep the fixture?', options: ['yes', 'no'] },
    ];
    const agent = editingAgent([fixes({ intents })]);
    const { forge, events } = await revise(root, head, {}, { agent });
    const [attempt, intent] = comments(forge);
    expect(attempt).toContain('- decision: Keep the fixture? (yes / no)');
    expect(attempt).not.toContain('noise');
    expect(intent).toContain('The fixture was stale.');
    expect(intent).not.toContain('tolva:revise');
    expect(reports(events)).toMatchObject([
      { dropped: [{ kind: 'suppress', reason: 'not allowed for repair-tests' }] },
    ]);
  });
});

describe('stage:revise resolve-conflicts', () => {
  it('asks the agent to resolve source conflicts and checks no markers remain', async () => {
    const { root, head, git } = await conflicting();
    const resolve = editingAgent([
      { files: { 'a.txt': 'fixed\n' }, reply: editReply('resolve-conflicts') },
    ]);
    const { out, events } = await revise(
      root,
      head,
      { mergeability: 'conflict' },
      { agent: resolve },
    );
    expect(out).toContain('merged the base and resolved its conflicts');
    expect(resolve.prompts[0]?.prompt).toContain('a.txt: has conflicts');
    git('fetch', '-q', 'origin');
    expect(git('show', `origin/${branch}:a.txt`)).toBe('fixed');
    expect(reports(events)).toMatchObject([
      { reports: [{ task: { kind: 'resolve-conflicts' } }], checks: 'passed' },
    ]);
  });

  it('asks again while markers remain, then escalates', async () => {
    const { root, head } = await conflicting();
    const lazy = editingAgent([{ reply: editReply('resolve-conflicts') }]);
    const { out, forge } = await revise(root, head, { mergeability: 'conflict' }, { agent: lazy });
    expect(out).toContain('conflicts in a.txt need a person');
    expect(lazy.prompts[1]?.prompt).toContain('a.txt still has conflict markers');
    expect(forge.addLabels).toHaveBeenCalledWith(5, ['tolva:needs-human'], 'pull');
  });
});
