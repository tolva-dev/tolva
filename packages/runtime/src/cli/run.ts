import { parseArgs, type ParseArgsOptionsConfig } from 'node:util';
import {
  exitCodes,
  type Command,
  type ExitCode,
  type InvokeOptions,
  type System,
} from './command.ts';
import { loadConfig, type Config, type ConfigSources } from '../config/config.ts';
import { CliError, messageOf } from './errors.ts';
import { renderCategory, renderCommandHelp, renderHelp } from './help.ts';
import { render } from './output.ts';
import { resolve } from './resolve.ts';
import { version } from './version.ts';
import type { EventReader } from '@tolva/core';
import { eventRecorder, type EventSink } from '../history/events.ts';
import { ulid } from '../history/ulid.ts';

export interface Io extends ConfigSources {
  stdout(output: string): void;
  stderr(output: string): void;
  readStdin(): Promise<string>;
  system: System;
  /** Where commands record run log events; nothing is recorded without it. */
  events?: EventSink;
  /** Where commands read earlier run log events; without it they see only their own. */
  history?: EventReader;
  /** The run id the next command gets; `invoke` sets it so the caller knows it. */
  run?: string;
}

const globalOptions = {
  json: { type: 'boolean' },
  'dry-run': { type: 'boolean' },
  input: { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} satisfies ParseArgsOptionsConfig;

export async function run(argv: string[], commands: Command[], io: Io): Promise<ExitCode> {
  try {
    return await dispatch(argv, commands, io);
  } catch (error) {
    io.stderr(`tolva: ${messageOf(error)}`);
    return exitCodes.error;
  }
}

async function dispatch([first, ...rest]: string[], commands: Command[], io: Io) {
  if (first === undefined || ['help', '--help', '-h'].includes(first)) {
    return print(io, renderHelp(commands));
  }
  if (first === '--version' || first === '-v') return print(io, version);
  const target = resolve(first, commands);
  if (target.kind === 'category')
    return print(io, renderCategory(target.category, target.commands));
  if (target.kind === 'unknown') throw new CliError(`unknown command "${first}"; run "tolva help"`);
  return execute(target.command, rest, io, commands);
}

async function execute(
  command: Command,
  args: string[],
  io: Io,
  commands: Command[],
): Promise<ExitCode> {
  const options = { ...globalOptions, ...command.options };
  const { values, positionals } = parseArgs({
    args,
    options,
    allowPositionals: true,
    strict: true,
  });
  if (values.help) return print(io, renderCommandHelp(command));
  const config = await configFor(command, io);
  const input = typeof values.input === 'string' ? await readInput(values.input, io) : undefined;
  const dryRun = values['dry-run'] === true;
  const context = {
    cwd: io.cwd,
    home: io.home,
    env: io.env,
    print: io.stdout,
    invoke: (argv: string[], cwd: string, options?: InvokeOptions) =>
      invoke(argv, cwd, commands, { ...io, ...options }),
    positionals,
    values,
    dryRun,
    input,
    config,
    system: io.system,
    events: eventRecorder(io.events, io.run, undefined, io.history),
  };
  const outcome = await command.run(context);
  io.stdout(
    render(
      command,
      outcome,
      values.json === true || (values as Record<string, unknown>).format === 'json',
    ),
  );
  return outcome.exitCode;
}

async function configFor(command: Command, io: Io): Promise<Config> {
  const config = await loadConfig(io);
  if (config.issues.length === 0 || command.acceptsConfigIssues) return config;
  const details = config.issues.map((issue) => `${issue.path}: ${issue.message}`).join('\n');
  throw new CliError(`invalid configuration\n${details}`);
}

async function readInput(source: string, io: Io): Promise<unknown> {
  const raw = source === '-' ? await io.readStdin() : await io.readFile(source);
  try {
    return JSON.parse(raw);
  } catch {
    throw new CliError(`--input ${source} is not valid JSON`);
  }
}

function print(io: Io, output: string): ExitCode {
  io.stdout(output);
  return exitCodes.ok;
}

async function invoke(argv: string[], cwd: string, commands: Command[], io: Io) {
  const output: string[] = [];
  const capture = (text: string) => output.push(text);
  const id = ulid();
  const code = await run(argv, commands, { ...io, cwd, run: id, stdout: capture, stderr: capture });
  return { code, output: output.join('\n'), run: id };
}
