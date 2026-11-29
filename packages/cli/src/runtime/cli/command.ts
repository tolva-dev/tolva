import type { ParseArgsOptionsConfig } from 'node:util';
import type { Effect } from '@tolva/core';
import type { Config } from '../config/config.ts';

export const categories = {
  repo: 'The repository as a whole',
  purpose: 'The purpose',
  feature: 'Features and their claims',
  quality: 'Quality aspects, indicators, and signals',
  stage: 'Ideas and pull requests moving through the stages',
  operate: 'Running the other commands and recording them',
} as const;

export type Category = keyof typeof categories;
export type Scope = 'read' | 'worktree' | 'forge' | 'process';

export interface Command<Result = unknown> {
  name: `${Category}:${string}`;
  aliases: string[];
  scope: Scope;
  summary: string;
  options: ParseArgsOptionsConfig;
  acceptsConfigIssues?: boolean;
  run(context: CommandContext): Promise<Outcome<Result>>;
  render(result: Result): string;
}

export interface Outcome<Result> {
  result: Result;
  effects: Effect[];
  exitCode: ExitCode;
  output?: string;
}

export interface CommandContext {
  cwd: string;
  home: string;
  env: Record<string, string | undefined>;
  print(output: string): void;
  invoke(argv: string[], cwd: string): Promise<{ code: number; output: string }>;
  positionals: string[];
  values: Record<string, unknown>;
  dryRun: boolean;
  input: unknown;
  config: Config;
  system: System;
}

export interface System {
  nodeVersion: string;
  commandExists(name: string): boolean;
}

export const exitCodes = { ok: 0, negative: 1, error: 2, waiting: 3 } as const;
export type ExitCode = (typeof exitCodes)[keyof typeof exitCodes];

export function categoryOf(command: Command): Category {
  return command.name.split(':')[0] as Category;
}
