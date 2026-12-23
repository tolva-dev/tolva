import type { ParseArgsOptionsConfig } from 'node:util';
import type { Effect, EventReader, ToolSource } from '@tolva/core';
import type { Config } from '../config/config.ts';
import type { EventRecorder, EventSink } from '../history/events.ts';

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
  invoke(argv: string[], cwd: string, options?: InvokeOptions): Promise<Invoked>;
  positionals: string[];
  values: Record<string, unknown>;
  dryRun: boolean;
  input: unknown;
  config: Config;
  system: System;
  /** Records run log events under this command's run id. */
  events: EventRecorder;
}

export interface InvokeOptions {
  /** Record the invoked command's events here. */
  events?: EventSink;
  /** Where the invoked command reads earlier events from, for its counters. */
  history?: EventReader;
  /** The invoked command's environment, in place of this one's. */
  env?: Record<string, string | undefined>;
}

export interface Invoked {
  code: number;
  output: string;
  /** The invoked command's run id, which its events carry. */
  run: string;
}

export interface System {
  nodeVersion: string;
  commandExists(name: string): boolean;
  /** The local tools modules require, at `root`'s working tree or at `revision` (`toolSource`). */
  tools(context: CommandContext, root: string, revision?: string): ToolSource;
}

/** `restart`: `operate:daemon` drained to run on new code, for its supervisor to start it again. */
export const exitCodes = { ok: 0, negative: 1, error: 2, waiting: 3, restart: 75 } as const;
export type ExitCode = (typeof exitCodes)[keyof typeof exitCodes];

export function categoryOf(command: Command): Category {
  return command.name.split(':')[0] as Category;
}
