import { matchesGlob } from 'node:path';
import { noTools, type FileSystem } from '@tolva/core';
import { exitCodes, type Command } from './command.ts';
import type { Io } from './run.ts';

export interface FakeIo extends Io {
  out: string[];
  err: string[];
}

export function fakeIo(files: Record<string, string> = {}, overrides: Partial<Io> = {}): FakeIo {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    stdout: (output) => out.push(output),
    stderr: (output) => err.push(output),
    readFile: async (path) => {
      if (path in files) return files[path] as string;
      throw Object.assign(new Error(`ENOENT: ${path}`), { code: 'ENOENT' });
    },
    readStdin: async () => '',
    cwd: '/work',
    home: '/home/user',
    env: {},
    system: { nodeVersion: '26.8.2', commandExists: () => true, tools: () => noTools },
    ...overrides,
  };
}

export const echo: Command<{ positionals: string[]; dryRun: boolean; input: unknown }> = {
  name: 'quality:echo',
  aliases: ['echo'],
  scope: 'read',
  summary: 'Echo the context back',
  options: { loud: { type: 'boolean' } },
  run: async ({ positionals, dryRun, input }) => ({
    result: { positionals, dryRun, input },
    effects: [{ kind: 'comment', target: 'o/r#1', applied: !dryRun }],
    exitCode: exitCodes.ok,
  }),
  render: ({ positionals }) => positionals.join(' '),
};

export function memoryFs(files: Record<string, string>): FileSystem {
  return {
    read: async (path) => files[path],
    glob: async (pattern) =>
      Object.keys(files)
        .filter((path) => matchesGlob(path, pattern))
        .sort(),
  };
}
