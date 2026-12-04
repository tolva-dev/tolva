import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CommandOutcome } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { system } from '../../../runtime/cli/system.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { commandRunner, type CommandRunner } from '../../../runtime/tools/commands.ts';
import { fixCommand } from './index.ts';
import { dedupedPnpmLock, duplicatedPnpmProject } from './pnpm.fixtures.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';

interface Result {
  rule: string;
  status: string;
  resolved: boolean;
  detail?: string;
}

async function project() {
  const root = await temporaryDirectory('tolva-fix-commands-');
  await writeFiles(root, duplicatedPnpmProject);
  return root;
}

async function fix(root: string, runner: CommandRunner, ...argv: string[]) {
  const io = fakeIo({}, { cwd: root });
  const command = fixCommand(builtinModules, async () => fakeForge(), runner);
  await run(['fix', '--json', ...argv], [command] as never, io);
  const { result, effects } = JSON.parse(io.out[0] as string);
  const dedupe = (result.results as Result[]).find(
    (each) => each.rule === 'lockfile/duplicate-versions',
  );
  return { dedupe, commands: result.commands as string[], effects };
}

function fakeRunner(outcome: CommandOutcome, write?: string) {
  const calls: string[][] = [];
  const runner: CommandRunner = async (root, { command, args }) => {
    calls.push([root, command, ...args]);
    if (write) await writeFile(join(root, 'pnpm-lock.yaml'), write);
    return outcome;
  };
  return { calls, runner };
}

const dedupe = 'pnpm dedupe --lockfile-only --ignore-scripts --ignore-pnpmfile';

describe('quality:fix with ecosystem commands', () => {
  it('runs the dedupe in the working tree and confirms the duplicate is gone', async () => {
    const root = await project();
    const { calls, runner } = fakeRunner({ status: 'ran' }, dedupedPnpmLock);
    const { dedupe: result, commands } = await fix(root, runner);
    expect(calls).toEqual([[root, ...dedupe.split(' ')]]);
    expect(commands).toEqual([dedupe]);
    expect(result).toMatchObject({ status: 'fixed', resolved: true });
  });

  it('reports a fix whose tool is missing or whose command fails, and runs nothing on --dry-run', async () => {
    const root = await project();
    const missing = await fix(
      root,
      fakeRunner({ status: 'skipped', detail: 'pnpm is not installed' }).runner,
    );
    expect(missing.dedupe).toMatchObject({ status: 'unfixable', detail: 'pnpm is not installed' });
    const failed = await fix(
      root,
      fakeRunner({ status: 'failed', detail: 'exited with 1' }).runner,
    );
    expect(failed.dedupe).toMatchObject({ status: 'failed', resolved: false });
    const { calls, runner } = fakeRunner({ status: 'ran' });
    const dry = await fix(root, runner, '--dry-run');
    expect(calls).toEqual([]);
    expect(dry.effects).toContainEqual({ kind: 'run', target: dedupe, applied: false });
  });

  it.skipIf(!system.commandExists('pnpm'))(
    'dedupes a real pnpm lockfile',
    async () => {
      const root = await project();
      const runner = commandRunner({ env: process.env, commandExists: system.commandExists });
      const { dedupe: result } = await fix(root, runner);
      expect(result).toMatchObject({ status: 'fixed', resolved: true });
      expect(await readFile(join(root, 'pnpm-lock.yaml'), 'utf8')).not.toContain('ms@2.1.2');
    },
    60_000,
  );
});
