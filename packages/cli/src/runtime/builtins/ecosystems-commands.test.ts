import type { ProcessInput, ProcessOutput } from '@tolva/agents';
import type { FixCommand } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { commandRunner } from '../tools/commands.ts';
import { builtins } from './index.ts';

const done: ProcessOutput = { stdout: '', stderr: '', exitCode: 0, timedOut: false };
const update = { name: 'example.org/pkg', from: '1.0.0', to: '1.0.1', directory: 'sub' };
const commandsOf = (packageManager: string) =>
  builtins.ecosystems
    .flatMap((ecosystem) => ecosystem.commands ?? [])
    .find((each) => each.packageManager === packageManager);
const planned = (packageManager: string): FixCommand[] => {
  const commands = commandsOf(packageManager);
  return [...(commands?.update?.(update) ?? []), ...(commands?.syncLockfile?.() ?? [])];
};

function fakeRunner(installed: boolean) {
  const calls: ProcessInput[] = [];
  const run = async (input: ProcessInput) => (calls.push(input), done);
  const env = { PATH: '/bin', GH_TOKEN: 'secret' };
  return { calls, runCommand: commandRunner({ env, commandExists: () => installed, run }) };
}

describe('update and sync commands of the built-in ecosystems', () => {
  it.each([
    ['gomod', 'go'],
    ['uv', 'uv'],
    ['composer', 'composer'],
  ])('runs %s updates and syncs with %s, without forge credentials', async (manager, tool) => {
    const { calls, runCommand } = fakeRunner(true);
    const outcomes = await Promise.all(planned(manager).map((each) => runCommand('/w', each)));
    expect(outcomes.length).toBeGreaterThan(1);
    expect(outcomes.every((outcome) => outcome.status === 'ran')).toBe(true);
    expect(calls.every((call) => call.command === tool && call.env.GH_TOKEN === undefined)).toBe(
      true,
    );
  });

  it.each(['gomod', 'uv', 'composer'])('skips %s commands when the tool is missing', async (pm) => {
    const { calls, runCommand } = fakeRunner(false);
    const outcomes = await Promise.all(planned(pm).map((each) => runCommand('/w', each)));
    expect(new Set(outcomes.map((outcome) => outcome.status))).toEqual(new Set(['skipped']));
    expect(calls).toEqual([]);
  });

  it.each(['yarn', 'bundler', 'poetry', 'nuget'])('leaves %s to a report', (packageManager) => {
    expect(commandsOf(packageManager)).toBeUndefined();
  });
});
