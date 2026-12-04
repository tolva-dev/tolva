import { readFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { text } from 'node:stream/consumers';
import { commands } from './registry.ts';
import { run } from './runtime/cli/run.ts';
import { system } from './runtime/cli/system.ts';
import { prepareTempRoot } from './runtime/storage/startup.ts';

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
