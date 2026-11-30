import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { Agent } from '@tolva/agents';
import { parseUnifiedDiff, transitionFindings, type IsTestFile } from '@tolva/core';
import { git } from '../../../runtime/git/git.ts';

const sh = promisify(execFile);
const maxOutput = 30_000;

export interface TestRun {
  ok: boolean;
  output: string;
}

export async function runTests(path: string, command: string): Promise<TestRun> {
  return sh('sh', ['-c', command], { cwd: path, maxBuffer: 64 * 1024 * 1024 }).then(
    ({ stdout, stderr }) => ({ ok: true, output: `${stdout}${stderr}` }),
    (error: { stdout?: string; stderr?: string; message: string }) => ({
      ok: false,
      output: `${error.stdout ?? ''}${error.stderr ?? ''}` || error.message,
    }),
  );
}

export async function askAgent(
  agent: Agent,
  path: string,
  prompt: string,
): Promise<string | undefined> {
  const result = await agent.run({ cwd: path, prompt, mode: 'write' });
  return result.ok ? undefined : (result.error ?? 'the agent failed');
}

/** Refuses agent changes that remove assertions or skip tests, so a repair never weakens the tests. */
export async function tampering(path: string, isTest: IsTestFile): Promise<string | undefined> {
  const diff = await git(path, ['diff', '--no-color', 'HEAD']);
  const found = transitionFindings(parseUnifiedDiff(diff), null, isTest).filter(
    (f) => f.check === 'test-tampering',
  );
  return found.length > 0 ? found.map((f) => `${f.path}: ${f.message}`).join('; ') : undefined;
}

export async function leftoverMarkers(path: string, files: string[]): Promise<string[]> {
  const hits = await Promise.all(
    files.map(async (file) =>
      (await git(path, ['grep', '-n', '-e', '^<<<<<<< ', '--', file]).catch(() => ''))
        ? file
        : undefined,
    ),
  );
  return hits.filter((file): file is string => file !== undefined);
}

export function fixPrompt(output: string): string {
  return [
    'The tests of this repository (the current directory) fail. Fix the code so they pass.',
    'Change the code under test, not the tests: do not remove assertions, skip tests, or loosen',
    'expectations. Keep the change as small as possible. You cannot run commands; read the code.',
    '',
    'Test output:',
    '```',
    output.slice(-maxOutput),
    '```',
  ].join('\n');
}

export function conflictPrompt(files: string[]): string {
  return [
    'This repository (the current directory) is in the middle of merging its base branch, and these',
    'files have conflicts marked with <<<<<<<, =======, and >>>>>>>:',
    ...files.map((file) => `- ${file}`),
    '',
    'Resolve every conflict so that both sides keep working: keep the intent of the branch and the',
    'changes from the base. Remove all conflict markers. Do not change other files.',
  ].join('\n');
}
