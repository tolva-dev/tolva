import type { ProcessInput, ProcessOutput } from '@tolva/agents';
import { describe, expect, it } from 'vitest';
import { commandRunner, runCommands } from './commands.ts';

const done: ProcessOutput = { stdout: '', stderr: '', exitCode: 0, timedOut: false };
const dedupe = { command: 'toypm', args: ['dedupe'] };

function runner(output: Partial<ProcessOutput> = {}, installed = true) {
  const calls: ProcessInput[] = [];
  const run = async (input: ProcessInput) => {
    calls.push(input);
    return { ...done, ...output };
  };
  const env = { PATH: '/bin', GH_TOKEN: 'secret', NPM_TOKEN: 'secret', HOME: '/home/me' };
  const options = { env, commandExists: () => installed, run, timeoutMs: 5_000 };
  return { calls, runCommand: commandRunner(options) };
}

describe('commandRunner', () => {
  it('runs the command at the root without forge credentials and with a timeout', async () => {
    const { calls, runCommand } = runner();
    expect(await runCommand('/work', dedupe)).toEqual({ status: 'ran' });
    expect(calls[0]).toMatchObject({ command: 'toypm', args: ['dedupe'], cwd: '/work' });
    expect(calls[0]?.env).toEqual({ PATH: '/bin', HOME: '/home/me' });
    expect(calls[0]?.timeoutMs).toBe(5_000);
  });

  it('skips a command whose tool is not installed', async () => {
    const { calls, runCommand } = runner({}, false);
    const outcome = await runCommand('/work', dedupe);
    expect(outcome).toEqual({ status: 'skipped', detail: 'toypm is not installed' });
    expect(calls).toEqual([]);
  });

  it.each([
    [{ exitCode: 1, stderr: 'ERR\nno registry\n' }, 'toypm dedupe exited with 1: no registry'],
    [{ exitCode: 2, stdout: 'conflict' }, 'toypm dedupe exited with 2: conflict'],
    [{ exitCode: null, timedOut: true }, 'toypm dedupe timed out after 5s'],
  ])('fails on %o', async (output, detail) => {
    expect(await runner(output).runCommand('/work', dedupe)).toEqual({ status: 'failed', detail });
  });
});

describe('runCommands', () => {
  it('runs the planned commands in order', async () => {
    const { calls, runCommand } = runner();
    const planned = [
      { ...dedupe, fingerprints: ['a'] },
      { command: 'toypm', args: ['prune'], fingerprints: ['b'] },
    ];
    const outcomes = await runCommands('/work', planned, runCommand);
    expect(calls.map((call) => call.args)).toEqual([['dedupe'], ['prune']]);
    expect(outcomes.map(({ outcome }) => outcome.status)).toEqual(['ran', 'ran']);
  });
});
