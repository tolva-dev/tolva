import type { Agent } from '@tolva/agents';
import {
  matchesQuery,
  outputOf,
  type EventQuery,
  type Module,
  type ProviderContext,
  type RunEvent,
} from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { editReply, editingAgent } from '../../../runtime/edits/edits.fixtures.ts';
import { improveCommand } from './index.ts';

const notes = { id: 'notes', run: async ({ fs }: ProviderContext) => fs.read('NOTES.md') };

const notesModule: Module = {
  id: 'notes',
  summary: 'Notes',
  appliesTo: () => true,
  providers: [notes],
  rules: [
    {
      id: 'notes/unwritten',
      summary: 'Notes that are not written yet',
      aspect: 'usability',
      severity: 'low',
      uses: [notes.id],
      brief: 'Write the notes.',
      detect: (input) =>
        outputOf(input, notes) === 'written'
          ? []
          : [
              {
                rule: 'notes/unwritten',
                module: 'notes',
                severity: 'low',
                target: { kind: 'file', id: 'NOTES.md' },
                location: { path: 'NOTES.md', startLine: 1 },
                message: 'The notes are empty',
                value: {},
                fingerprint: 'n1',
                fixable: 'agent',
              },
            ],
    },
  ],
};

const fix = (status: Parameters<typeof editReply>[1] = 'done', fields = {}) =>
  editReply('fix-signals', status, fields);
const writes = (text: string) => ({ files: { 'NOTES.md': text }, reply: fix() });

async function improve(
  agent: Agent | undefined,
  files: Record<string, string> = {},
  events: RunEvent[] = [],
) {
  const { root, git } = await repositoryWithRemote({
    'NOTES.md': '',
    'a.test.ts': 'expect(a).toBe(1);\n',
    ...files,
  });
  const forge = fakeForge({ createPullRequest: vi.fn(async () => ({ number: 8, url: 'pull/8' })) });
  const history = (query: EventQuery) => events.filter((event) => matchesQuery(event, query));
  const io = fakeIo({}, { cwd: root, events: (event) => events.push(event), history });
  const code = await run(
    ['improve', '--json'],
    [
      improveCommand(
        [notesModule],
        async () => forge,
        () => agent,
      ),
    ] as never,
    io,
  );
  return { code, result: JSON.parse(io.out.join('\n')).result, forge, git, events };
}

const reports = (events: RunEvent[]) =>
  events.filter((event) => event.kind === 'agent/report').map((event) => event.payload);

const declines = (events: RunEvent[]) =>
  events.filter((event) => event.kind === 'improve/declined');

describe('stage:improve with an agent', () => {
  it('sends a fix-signals task in write mode and opens a pull request once the signal is gone', async () => {
    const changes = [
      { path: 'NOTES.md', why: 'wrote them' },
      { path: 'b.ts', why: 'unused' },
    ];
    const agent = editingAgent([
      { files: { 'NOTES.md': 'written' }, reply: fix('done', { changes }) },
    ]);
    const { code, result, forge, git, events } = await improve(agent);
    expect(code).toBe(0);
    expect(result).toMatchObject({ outcome: 'opened', fixer: 'agent', rule: 'notes/unwritten' });
    expect(agent.prompts[0]).toMatchObject({ mode: 'write', schema: { type: 'object' } });
    expect(agent.prompts[0]?.prompt).toContain('Write the notes.');
    expect(agent.prompts[0]?.prompt).toContain('NOTES.md:1: The notes are empty');
    expect(git('show', 'origin/tolva/improve/notes-unwritten:NOTES.md')).toBe('written');
    const body = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body;
    expect(body).toContain('an agent following');
    expect(body).toContain('**Agent** (`fix-signals`, done): fix-signals done');
    expect(body).toContain('Listed by the agent but unchanged: `b.ts`');
    expect(reports(events)).toMatchObject([
      { stage: 'improve', outcome: 'ran', reports: [{ status: 'done' }], checks: 'passed' },
    ]);
    expect(body).not.toContain('**Recipe evidence**');
    expect(events.find((event) => event.kind === 'recipe/result')).toMatchObject({
      subject: { kind: 'pull', number: 8 },
      payload: { recipe: 'improve-fix', calls: 'repository', steps: [{ step: 'fix' }] },
    });
  });

  it('refuses changes that weaken tests and changes that resolve nothing', async () => {
    const weakening = { files: { 'NOTES.md': 'written', 'a.test.ts': '\n' }, reply: fix() };
    const weakened = await improve(editingAgent([weakening]));
    expect(weakened.result).toMatchObject({
      outcome: 'refused',
      detail: expect.stringContaining('weakens tests'),
    });
    expect(reports(weakened.events)).toMatchObject([{ checks: 'refused' }]);
    const unresolved = await improve(editingAgent([writes('still empty')]));
    expect(unresolved.result).toMatchObject({
      outcome: 'unfixed',
      detail: 'no signal was resolved by the agent',
    });
    expect(reports(unresolved.events)).toMatchObject([{ checks: 'failed' }, { checks: 'failed' }]);
    expect(unresolved.forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('reports agents that fail or change nothing', async () => {
    const failing: Agent = {
      name: 'codex',
      run: async () => ({ agent: 'codex', ok: false, message: '', error: 'timed out' }),
    };
    const failed = await improve(failing);
    expect(failed.result).toMatchObject({ outcome: 'unfixed', detail: 'timed out' });
    expect(reports(failed.events)).toMatchObject([{ agent: 'codex', outcome: 'failed' }]);
    expect((await improve(editingAgent([{ reply: fix() }]))).result).toMatchObject({
      detail: 'the agent changed nothing',
    });
  });

  it('skips agent-only rules when no agent is available', async () => {
    const { result } = await improve(undefined);
    expect(result.outcome).toBe('idle');
  });

  it('asks a partial fix again in the same session with the findings that remain', async () => {
    const agent = editingAgent([
      { files: { 'NOTES.md': 'still empty' }, reply: fix('partial') },
      writes('written'),
    ]);
    const { result, events } = await improve(agent);
    expect(result).toMatchObject({ outcome: 'opened' });
    expect(agent.prompts[1]).toMatchObject({
      session: 's-1',
      prompt: expect.stringContaining('NOTES.md:1: The notes are empty'),
    });
    expect(reports(events).map((report) => report.reports?.[0]?.status)).toEqual([
      'partial',
      'done',
    ]);
  });

  it('skips with the blockers when the agent is blocked, without asking again', async () => {
    const blockers = [{ kind: 'information', detail: 'what should the notes say?' }];
    const agent = editingAgent([{ reply: fix('blocked', { blockers }) }]);
    const { code, result, events, forge } = await improve(agent);
    expect(code).toBe(1);
    expect(result).toMatchObject({
      outcome: 'blocked',
      detail:
        'the agent is blocked: fix-signals blocked Blockers: information: what should the notes say?',
    });
    expect(agent.prompts).toHaveLength(1);
    expect(forge.createPullRequest).not.toHaveBeenCalled();
    expect(reports(events)).toMatchObject([
      { reports: [{ status: 'blocked', blockers }], checks: 'not-run' },
    ]);
    expect(declines(events)).toMatchObject([
      {
        subject: { kind: 'repository' },
        payload: { rule: 'notes/unwritten', fingerprints: ['n1'], outcome: 'blocked' },
      },
    ]);
  });

  it('records a declined task as evidence and opens nothing', async () => {
    const intents = [{ kind: 'suppress', fingerprint: 'n1', reason: 'notes are optional here' }];
    const reply = fix('declined', { summary: 'a false positive', intents });
    const { result, events, forge } = await improve(editingAgent([{ reply }]));
    expect(result).toMatchObject({
      outcome: 'declined',
      detail: 'the agent declined: a false positive',
    });
    expect(forge.createPullRequest).not.toHaveBeenCalled();
    expect(reports(events)).toMatchObject([
      { reports: [{ status: 'declined', intents }], dropped: [] },
    ]);
    expect(events.find((event) => event.kind === 'recipe/result')).toMatchObject({
      subject: { kind: 'repository' },
      version: expect.stringMatching(/^[0-9a-f]{40}$/),
      payload: { recipe: 'improve-fix', calls: 'repository' },
    });
    expect(declines(events)).toMatchObject([
      {
        subject: { kind: 'repository' },
        version: expect.stringMatching(/^[0-9a-f]{40}$/),
        payload: {
          rule: 'notes/unwritten',
          fingerprints: ['n1'],
          outcome: 'declined',
          reason: 'the agent declined: a false positive',
          suppress: [{ fingerprint: 'n1', reason: 'notes are optional here' }],
        },
      },
    ]);
  });

  it('cools a declined candidate down, so the next pass leaves its signals alone', async () => {
    const events: RunEvent[] = [];
    const reply = fix('declined', { summary: 'a false positive' });
    const agent = editingAgent([{ reply }, { reply }]);
    await improve(agent, {}, events);
    const again = await improve(agent, {}, events);
    expect(again.result).toMatchObject({ outcome: 'idle' });
    expect(agent.prompts).toHaveLength(1);
    expect(declines(events)).toHaveLength(1);
  });

  it('posts comment intents on the opened pull request and lists the others as follow-ups', async () => {
    const intents = [
      { kind: 'comment', body: 'Notes are now required.' },
      { kind: 'followup', title: 'Document the notes format', body: 'b' },
    ];
    const agent = editingAgent([
      { files: { 'NOTES.md': 'written' }, reply: fix('done', { intents }) },
    ]);
    const { forge, events } = await improve(agent);
    expect(vi.mocked(forge.comment).mock.calls[0]).toEqual([
      8,
      expect.stringContaining('Notes are now required.'),
      'pull',
    ]);
    expect(vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body).toContain(
      '- follow-up: Document the notes format',
    );
    const writes = events.filter((event) => event.kind === 'write');
    expect(writes.map((event) => event.payload.kind)).toEqual(['push', 'pull-open', 'comment']);
    expect(writes.at(-1)?.payload).toMatchObject({
      kind: 'comment',
      source: { command: 'stage:improve', intent: 'comment' },
    });
  });
});
