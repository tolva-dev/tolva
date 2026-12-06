import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { text } from 'node:stream/consumers';
import { commands } from './registry.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { system } from '@tolva/runtime/cli/system.ts';
import { prepareTempRoot } from '@tolva/runtime/storage/startup.ts';

/** Runs the command the process was started with; `main.ts` loads this after the compile cache. */
export async function start(): Promise<void> {
  await prepareTempRoot();
  process.exitCode = await run(process.argv.slice(2), commands, {
    stdout: (output) => process.stdout.write(`${output}\n`),
    stderr: (output) => process.stderr.write(`${output}\n`),
    readFile: (path) => readFile(path, 'utf8'),
    readStdin: () => text(process.stdin),
    cwd: process.cwd(),
    home: homedir(),
    env: process.env,
    system,
  });
}
