import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Agent, AgentTask } from '@tolva/agents';
import { outputOf, type Module, type ProviderContext } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../forge.fixtures.ts';
import { repositoryWithRemote } from '../../git.fixtures.ts';
import { fakeIo } from '../../io.fixtures.ts';
import { run } from '../../run.ts';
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

function agentWriting(files: Record<string, string>): Agent & { tasks: AgentTask[] } {
  const tasks: AgentTask[] = [];
  return {
    name: 'claude',
    tasks,
    run: async (task) => {
      tasks.push(task);
      await Promise.all(
        Object.entries(files).map(([path, content]) => writeFile(join(task.cwd, path), content)),
      );
      return { agent: 'claude', ok: true, message: 'done' };
    },
  };
}

async function improve(agent: Agent | undefined, files: Record<string, string> = {}) {
  const { root, git } = await repositoryWithRemote({
    'NOTES.md': '',
    'a.test.ts': 'expect(a).toBe(1);\n',
    ...files,
  });
  const forge = fakeForge({ createPullRequest: vi.fn(async () => ({ number: 8, url: 'pull/8' })) });
  const io = fakeIo({}, { cwd: root });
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
  return { code, result: JSON.parse(io.out.join('\n')).result, forge, git };
}

describe('stage:improve with an agent', () => {
  it('hands the rule’s brief to the agent in write mode and opens a pull request once the signal is gone', async () => {
    const agent = agentWriting({ 'NOTES.md': 'written' });
    const { code, result, forge, git } = await improve(agent);
    expect(code).toBe(0);
    expect(result).toMatchObject({ outcome: 'opened', fixer: 'agent', rule: 'notes/unwritten' });
    expect(agent.tasks[0]?.mode).toBe('write');
    expect(agent.tasks[0]?.prompt).toContain('Write the notes.');
    expect(agent.tasks[0]?.prompt).toContain('NOTES.md:1: The notes are empty');
    expect(git('show', 'origin/tolva/improve/notes-unwritten:NOTES.md')).toBe('written');
    expect(vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body).toContain(
      'an agent following',
    );
  });

  it('reverts changes outside the scope, and refuses changes that resolve nothing', async () => {
    const outside = await improve(
      agentWriting({ 'NOTES.md': 'written', 'a.test.ts': '\n', 'other.md': 'x' }),
    );
    expect(outside.result).toMatchObject({ outcome: 'opened' });
    expect(outside.git('show', 'origin/tolva/improve/notes-unwritten:a.test.ts')).toBe(
      'expect(a).toBe(1);',
    );
    expect(() => outside.git('show', 'origin/tolva/improve/notes-unwritten:other.md')).toThrow();
    const onlyOutside = await improve(agentWriting({ 'a.test.ts': '\n' }));
    expect(onlyOutside.result).toMatchObject({
      outcome: 'unfixed',
      detail: 'the agent changed only files outside its scope (a.test.ts)',
    });
    const unresolved = await improve(agentWriting({ 'NOTES.md': 'still empty' }));
    expect(unresolved.result).toMatchObject({
      outcome: 'unfixed',
      detail: 'no signal was resolved by the agent',
    });
    expect(unresolved.forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('reports agents that fail or change nothing', async () => {
    const failing: Agent = {
      name: 'codex',
      run: async () => ({ agent: 'codex', ok: false, message: '', error: 'timed out' }),
    };
    expect((await improve(failing)).result).toMatchObject({
      outcome: 'unfixed',
      detail: 'timed out',
    });
    expect((await improve(agentWriting({}))).result).toMatchObject({
      detail: 'the agent changed nothing',
    });
  });

  it('skips agent-only rules when no agent is available', async () => {
    const { result } = await improve(undefined);
    expect(result.outcome).toBe('idle');
  });

  it('tells the same session which findings remain, once', async () => {
    const tasks: AgentTask[] = [];
    const learning: Agent = {
      name: 'claude',
      run: async (task) => {
        tasks.push(task);
        await writeFile(join(task.cwd, 'NOTES.md'), tasks.length === 1 ? 'still empty' : 'written');
        return { agent: 'claude', ok: true, message: 'done', session: 's-9' };
      },
    };
    const { result } = await improve(learning);
    expect(result).toMatchObject({ outcome: 'opened' });
    expect(tasks[1]).toMatchObject({
      session: 's-9',
      prompt: expect.stringContaining('NOTES.md:1: The notes are empty'),
    });
  });
});
