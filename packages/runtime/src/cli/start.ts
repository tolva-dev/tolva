import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { text } from 'node:stream/consumers';
import type { Command } from './command.ts';
import { run } from './run.ts';
import { system } from './system.ts';
import { prepareTempRoot } from '../storage/startup.ts';

/** Runs the command the process was started with, from `commands`, and sets the exit code. */
export async function startCommands(commands: Command[]): Promise<void> {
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
