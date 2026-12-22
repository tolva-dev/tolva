import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Agent, AgentPrompt } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { editReply, editingAgent, type EditStep } from '@tolva/runtime/edits/edits.fixtures.ts';
import { branch, repository, revise } from './revise.fixtures.ts';

const lintLog = [
  '##[group]Run pnpm lint',
  '$ prettier --check .',
  '[warn] a.ts',
  '##[error]Process completed with exit code 1.',
].join('\n');

const logs = [
  {
    check: 'check',
    job: '21',
    url: 'https://ci/21',
    provider: 'github-actions',
    steps: [{ name: 'Run pnpm lint', lines: { start: 1, end: 4 } }],
    text: lintLog,
  },
];

/** An agent that edits as told and records the log files it could read during its call. */
function readingAgent(steps: EditStep[]): Agent & { prompts: AgentPrompt[]; read: string[] } {
  const inner = editingAgent(steps);
  const read: string[] = [];
  return {
    ...inner,
    read,
    run: async (prompt) => {
      const [dir] = prompt.readDirs ?? [];
      const files = dir ? (await readdir(dir)).sort() : [];
      read.push(
        ...(await Promise.all(files.map((file) => readFile(join(dir ?? '', file), 'utf8')))),
      );
      return inner.run(prompt);
    },
  };
}

const comments = (forge: Awaited<ReturnType<typeof revise>>['forge']) =>
  vi.mocked(forge.comment).mock.calls.map(([, body]) => body);

describe('stage:revise with the failing CI job logs', () => {
  it('repairs a lint failure from the job log alone, with no fix or test command', async () => {
    const { root, head, git } = await repository(
      { 'a.ts': 'ok\n' },
      { 'a.ts': 'bad  \n' },
      undefined,
      '',
    );
    const agent = readingAgent([{ files: { 'a.ts': 'bad\n' }, reply: editReply('repair-tests') }]);
    const checks = [{ name: 'check', conclusion: 'failure' }];
    const { out, forge } = await revise(root, head, {}, { agent, logs, checks });
    expect(out).toContain('push (applied fixes)');
    git('fetch', '-q', 'origin');
    expect(git('show', `origin/${branch}:a.ts`)).toBe('bad');
    const prompt = agent.prompts[0];
    const [dir] = prompt?.readDirs ?? [];
    expect(prompt?.prompt).toContain(
      `- check (github-actions job 21, https://ci/21): log ${dir}/check.21.log; failing steps: Run pnpm lint (lines 1-4)`,
    );
    expect(prompt?.prompt).toContain(`Index of the log files: ${dir}/index.json`);
    expect(prompt?.prompt).not.toContain('[warn] a.ts');
    expect(prompt?.system).toBeUndefined();
    expect(agent.read).toEqual([lintLog, expect.stringContaining(`"head": "${head}"`)]);
    await expect(readdir(dir ?? '')).rejects.toThrow();
    const [comment] = comments(forge);
    expect(comment).toContain('Failing checks: `check`. CI logs given to the agent: `check`.');
    expect(comment).not.toContain('[warn]');
  });

  it('always asks the agent, with the fixes’ output and diff, and pushes an empty edit', async () => {
    const { root, head, git } = await repository({ 'a.txt': 'ok\n' }, { 'a.txt': 'bad\n' });
    const agent = readingAgent([{ reply: editReply('repair-tests') }]);
    const { out, forge } = await revise(root, head, {}, { agent });
    expect(out).toContain('push (applied fixes)');
    git('fetch', '-q', 'origin');
    expect(git('show', `origin/${branch}:a.txt`)).toBe('good');
    const prompt = agent.prompts[0]?.prompt ?? '';
    expect(prompt).toContain('Fix commands output:\n$ sed -i s/bad/good/ a.txt');
    expect(prompt).toMatch(/Fix commands diff:\n[\s\S]*-bad\n\+good/);
    expect(prompt).toContain('- check: no log could be read');
    expect(agent.prompts[0]?.readDirs).toBeUndefined();
    expect(comments(forge)[0]).toContain('Failing checks: `check`.');
    expect(comments(forge)[0]).not.toContain('CI logs given');
  });

  it('gives the agent the CI logs together with the failing test output', async () => {
    const config = 'revise:\n  test: "grep -q fixed a.txt || (echo still broken; exit 1)"\n';
    const broken = { 'a.txt': 'broken\n' };
    const { root, head } = await repository({ 'a.txt': 'ok\n' }, broken, undefined, config);
    const agent = readingAgent([
      { files: { 'a.txt': 'fixed\n' }, reply: editReply('repair-tests') },
    ]);
    const { out } = await revise(root, head, {}, { agent, logs });
    expect(out).toContain('push (applied fixes)');
    const prompt = agent.prompts[0]?.prompt ?? '';
    expect(prompt).toContain('Test output (failing):\nstill broken');
    expect(prompt).toContain('log ');
    expect(agent.read[0]).toBe(lintLog);
  });

  it('keeps going when a fix command fails, and hands its exit code and output to the agent', async () => {
    const fix = 'echo "[error] ci.yml: SyntaxError: Implicit map keys" >&2; exit 2';
    const config = `revise:\n  fix: [${JSON.stringify(fix)}]\n`;
    const { root, head, git } = await repository(
      { 'ci.yml': 'steps:\n  - name: ok\n' },
      { 'ci.yml': 'steps:\n  - name:The tag\n' },
      undefined,
      config,
    );
    const agent = readingAgent([
      { files: { 'ci.yml': 'steps:\n  - name: The tag\n' }, reply: editReply('repair-tests') },
    ]);
    const { code, out } = await revise(root, head, {}, { agent, logs });
    expect(code).toBe(3);
    expect(out).toContain('push (applied fixes)');
    const prompt = agent.prompts[0]?.prompt ?? '';
    expect(prompt).toContain(
      `Fix commands output:\n$ ${fix}\n[error] ci.yml: SyntaxError: Implicit map keys\n(exit 2)`,
    );
    git('fetch', '-q', 'origin');
    expect(git('show', `origin/${branch}:ci.yml`)).toContain('- name: The tag');
  });
});
