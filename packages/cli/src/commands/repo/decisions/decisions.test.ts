import { outputOf, type Module, type ProviderContext, type RunEvent } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { recordingTools, toyModule } from '../../../runtime/tools/tools.fixtures.ts';
import { decisionsCommand } from './index.ts';
import type { DecisionResult } from './steps.ts';

const leaks = 'a\nb\nc\nd\ne\n';

describe('repo:decisions', () => {
  it('opens a decision issue for an indicator in breach that no rule can fix', async () => {
    const { root } = await repositoryWithRemote({ 'secrets.txt': leaks });
    const forge = fakeForge();
    const { code, envelope, events } = await decisions(root, forge);
    expect(code).toBe(0);
    expect(events.filter((event) => event.kind === 'decision/asked')).toMatchObject([
      {
        subject: { kind: 'repository' },
        version: '5',
        payload: {
          topic: 'breach',
          about: 'indicator/secrets/leak',
          where: 'issue/9',
          options: ['accept', 'hold', 'wait'],
        },
      },
    ]);
    expect(envelope.result.decisions).toEqual([
      {
        id: expect.stringMatching(/^decision\/breach\//),
        topic: 'breach',
        outcome: 'created',
        number: 9,
      },
    ]);
    const input = vi.mocked(forge.createIssue).mock.calls[0]?.[0];
    expect(input?.title).toBe('Decision: secrets/leak is in breach');
    expect(input?.labels).toEqual(['tolva:decision']);
    expect(input?.body).toContain('`/tolva hold [reason]`');
  });

  it('plans the issue without writing it on --dry-run', async () => {
    const { root } = await repositoryWithRemote({ 'secrets.txt': leaks });
    const forge = fakeForge();
    const { envelope, events } = await decisions(root, forge, '--dry-run');
    expect(envelope.effects).toMatchObject([{ kind: 'open-issue', applied: false }]);
    expect(events.some((event) => event.kind === 'decision/asked')).toBe(false);
    expect(forge.createIssue).not.toHaveBeenCalled();
  });

  it('applies a writer’s answer and closes the issue', async () => {
    const { root } = await repositoryWithRemote({ 'secrets.txt': leaks });
    const body = await askedBody(root);
    const open: Issue = { number: 4, url: 'u', title: 't', body, labels: [], state: 'open' };
    const forge = fakeForge({
      labeledIssues: vi.fn(async () => [open]),
      issueComments: vi.fn(async () => [
        { author: 'owner', body: '/tolva wait', createdAt: '2999-01-01T00:00:00Z' },
      ]),
      canWrite: vi.fn(async (login: string) => login === 'owner'),
      issue: vi.fn(async () => ({ ...open, pull: false })),
    });
    const { envelope } = await decisions(root, forge);
    expect(envelope.result.decisions).toMatchObject([
      { outcome: 'closed', number: 4, applied: { verb: 'wait', by: 'owner' } },
    ]);
    expect(forge.updateIssue).toHaveBeenCalledWith(4, {
      body: body.replace(/(<!-- tolva:decision [^>]*?) -->/, '$1 resolved=wait -->'),
    });
    expect(forge.comment).toHaveBeenCalledWith(4, expect.stringContaining('chose `wait`'), 'issue');
    expect(forge.updateIssue).toHaveBeenLastCalledWith(4, { state: 'closed' });
  });

  it('runs tools at the default branch', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    const { system, calls } = recordingTools();
    const io = fakeIo({}, { cwd: root, system });
    const command = decisionsCommand(
      [toyModule],
      async () => fakeForge(),
      async () => [],
    );
    expect(await run(['repo:decisions', '--dry-run'], [command] as never, io)).toBe(0);
    const revision = git('rev-parse', 'origin/main');
    expect(calls).toEqual([{ root, revision, runs: ['toy 1.2.3'] }]);
  });
});

async function askedBody(root: string): Promise<string> {
  const forge = fakeForge();
  await decisions(root, forge);
  return vi.mocked(forge.createIssue).mock.calls[0]?.[0]?.body ?? '';
}

async function decisions(root: string, forge: ReturnType<typeof fakeForge>, ...argv: string[]) {
  const events: RunEvent[] = [];
  const io = fakeIo({}, { cwd: root, events: (event) => events.push(event) });
  const history = async () => [{ commit: 'c', recordedAt: 'r', values: { 'secrets/leak': 0 } }];
  const command = decisionsCommand([secrets], async () => forge, history);
  const code = await run(['repo:decisions', '--json', ...argv], [command] as never, io);
  return { code, envelope: JSON.parse(io.out.join('\n')), events };
}

const secretsFile = {
  id: 'secrets-file',
  run: async ({ fs }: ProviderContext) => fs.read('secrets.txt'),
};

const secrets: Module = {
  id: 'secrets',
  summary: 'Finds secrets',
  appliesTo: () => true,
  providers: [secretsFile],
  rules: [
    {
      id: 'secrets/leak',
      summary: 'Leaked secrets',
      aspect: 'security',
      severity: 'high',
      uses: [secretsFile.id],
      detect: (input) =>
        (outputOf(input, secretsFile) ?? '')
          .split('\n')
          .filter(Boolean)
          .map((line) => ({
            rule: 'secrets/leak',
            module: 'secrets',
            severity: 'high' as const,
            target: { kind: 'file', id: 'secrets.txt' },
            location: { path: 'secrets.txt' },
            message: line,
            value: {},
            fingerprint: line,
            fixable: 'none' as const,
          })),
    },
  ],
};

describe('repo:decisions text output', () => {
  const render = (decisions: DecisionResult[]) =>
    decisionsCommand().render?.({ base: 'main', decisions });

  it('says when there is nothing to ask', () => {
    expect(render([])).toBe('no decisions to ask on main');
  });

  it.each<[DecisionResult, string]>([
    [{ id: 'd1', topic: 'breach', outcome: 'created', number: 4 }, 'created #4: breach d1'],
    [{ id: 'd2', outcome: 'closed' }, 'closed: decision d2'],
    [
      { id: 'd3', topic: 'breach', outcome: 'settled', number: 5, applied: { verb: 'accept' } },
      'settled #5: breach d3 (accept)',
    ],
  ])('describes %o as one line', (result, line) => {
    expect(render([result])).toBe(line);
  });
});
