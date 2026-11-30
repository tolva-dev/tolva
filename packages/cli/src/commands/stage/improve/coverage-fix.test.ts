import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Agent, ProcessInput, ProcessOutput } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { editReply, editingAgent } from '../../../runtime/edits/edits.fixtures.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import type { Module } from '@tolva/core';
import type { System } from '../../../runtime/cli/command.ts';
import { recordingTools, toyModule } from '../../../runtime/tools/tools.fixtures.ts';
import { improveCommand } from './index.ts';

const coverageModules = builtinModules.filter((module) => module.id === 'coverage');
const source = 'export const a = (x: number) => {\n  if (x > 0) return 1;\n  return 2;\n};\n';
const vitestWithCoverage = { vitest: '4.0.0', '@vitest/coverage-v8': '4.0.0' };

/** lcov for `src/a.ts` (three lines) and `src/b.ts` (two lines, one uncovered). */
const lcov = (aUncovered: number[]) =>
  [record('src/a.ts', [1, 2, 3], aUncovered), record('src/b.ts', [1, 5], [5])].join('\n');

function record(path: string, lines: number[], uncovered: number[]) {
  const hits = lines.map((line) => `DA:${line},${uncovered.includes(line) ? 0 : 1}`);
  const hit = lines.length - uncovered.length;
  return [`SF:${path}`, ...hits, `LF:${lines.length}`, `LH:${hit}`, 'end_of_record'].join('\n');
}

/** A fake process runner: the install passes, the tests pass or fail, and write the given lcov. */
function fakeRunner(written: string | undefined, testsPass = true) {
  const calls: ProcessInput[] = [];
  const runner = async (input: ProcessInput): Promise<ProcessOutput> => {
    calls.push(input);
    const directory = input.args.find((arg) => arg.startsWith('--coverage.reportsDirectory='));
    if (!directory) return { stdout: 'installed', stderr: '', exitCode: 0, timedOut: false };
    if (!testsPass)
      return { stdout: 'FAIL src/a.test.ts', stderr: '', exitCode: 1, timedOut: false };
    const path = directory.split('=')[1] ?? '';
    if (written !== undefined) await writeLcov(path, written);
    return { stdout: 'ok', stderr: '', exitCode: 0, timedOut: false };
  };
  return Object.assign(runner, { calls });
}

async function writeLcov(directory: string, text: string) {
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, 'lcov.info'), text);
}

const fix = (status: Parameters<typeof editReply>[1] = 'done') => editReply('fix-signals', status);
const addsTest = {
  files: { 'src/a.test.ts': 'it("a", () => expect(a(1)).toBe(1));\n' },
  reply: fix(),
};

async function improve(
  agent: Agent,
  runner: ReturnType<typeof fakeRunner>,
  devDependencies: Record<string, string> = vitestWithCoverage,
  { system, modules = coverageModules }: { system?: System; modules?: Module[] } = {},
) {
  const { root } = await repositoryWithRemote({
    'package.json': JSON.stringify({ devDependencies }),
    'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
    'src/a.ts': source,
    'src/b.ts': 'export const b = 1;\n',
  });
  const forge = fakeForge({
    createPullRequest: vi.fn(async () => ({ number: 9, url: 'pull/9' })),
    artifact: vi.fn(async (_: string, name: string) =>
      name === 'tolva-coverage' ? new Map([['lcov.info', lcov([2, 3])]]) : undefined,
    ),
  });
  const env = { GH_TOKEN: 'secret', PATH: '/usr/bin' };
  const io = fakeIo({}, { cwd: root, env, ...(system && { system }) });
  const command = improveCommand(
    modules,
    async () => forge,
    () => agent,
    runner,
  );
  const code = await run(['improve', '--json'], [command] as never, io);
  const body = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body ?? '';
  return { code, result: JSON.parse(io.out.join('\n')).result, body, forge, root };
}

describe('stage:improve on coverage signals', () => {
  it('asks for tests of the least-covered file and opens once its coverage rises', async () => {
    const agent = editingAgent([addsTest]);
    const runner = fakeRunner(lcov([3]));
    const { result, body } = await improve(agent, runner);
    expect(result).toMatchObject({ outcome: 'opened', rule: 'coverage/lines', fixer: 'agent' });
    expect(result.signals).toHaveLength(1);
    const prompt = agent.prompts[0]?.prompt ?? '';
    expect(prompt).toContain('src/a.ts:2: 2 of 3 lines uncovered: 2-3');
    expect(prompt).not.toContain('src/b.ts');
    expect(prompt).toContain('Change only test files');
    expect(runner.calls.map((call) => [call.command, call.args[0]])).toEqual([
      ['pnpm', 'install'],
      ['pnpm', 'exec'],
    ]);
    expect(runner.calls[0]?.env).toEqual({ PATH: '/usr/bin' });
    expect(body).toContain('| `coverage/lines` | 40 | 60 | ok |');
    expect(body).toContain(
      're-measured in the fix worktree with `pnpm install --frozen-lockfile --ignore-scripts && pnpm exec vitest run --coverage.enabled --coverage.reporter=lcov --coverage.reportsDirectory=<report-dir>`',
    );
  });

  it('rejects a fix that changes a source file without asking again', async () => {
    const agent = editingAgent([{ files: { ...addsTest.files, 'src/a.ts': '' }, reply: fix() }]);
    const { result, forge } = await improve(agent, fakeRunner(lcov([])));
    expect(result).toMatchObject({
      outcome: 'refused',
      detail: 'the fix may change only test files (src/a.ts)',
    });
    expect(agent.prompts).toHaveLength(1);
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('asks again with the ranges left when coverage did not rise, then gives up', async () => {
    const agent = editingAgent([addsTest]);
    const { result, forge } = await improve(agent, fakeRunner(lcov([2, 3])));
    expect(result).toMatchObject({
      outcome: 'unfixed',
      detail: expect.stringContaining('no signal improved when re-measured with pnpm install'),
    });
    expect(agent.prompts[1]?.prompt).toContain('src/a.ts:2: 2 of 3 lines uncovered: 2-3');
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('returns the test output when the tests fail', async () => {
    const agent = editingAgent([addsTest]);
    const { result } = await improve(agent, fakeRunner(undefined, false));
    expect(result).toMatchObject({
      outcome: 'unfixed',
      detail: 'the tests fail after the agent’s change',
    });
    expect(agent.prompts[1]?.prompt).toContain('FAIL src/a.test.ts');
  });

  it('accepts a test-only fix unmeasured when no ecosystem command measures coverage', async () => {
    const runner = fakeRunner(lcov([]));
    const { result, body } = await improve(editingAgent([addsTest]), runner, { vitest: '4.0.0' });
    expect(result).toMatchObject({ outcome: 'opened' });
    expect(runner.calls).toEqual([]);
    expect(body).toContain('| `coverage/lines` | 40 | not re-measured | ok |');
    expect(body).toContain('Coverage not re-measured: no ecosystem command runs the tests');
  });

  it('runs tools at the fix worktree when re-measuring', async () => {
    const { system, calls } = recordingTools('');
    const modules = [...coverageModules, toyModule];
    const agent = editingAgent([addsTest]);
    const { result, root } = await improve(agent, fakeRunner(lcov([3])), undefined, {
      system,
      modules,
    });
    expect(result).toMatchObject({ outcome: 'opened' });
    const remeasured = calls.at(-1);
    expect(calls.length).toBeGreaterThan(1);
    expect(remeasured).toMatchObject({ revision: undefined, runs: ['toy 1.2.3'] });
    expect(remeasured?.root).not.toBe(root);
  });
});
