import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { commandLine, settleCommands, type FixPlan, type FixResult } from '@tolva/core';
import { runCommands, type CommandRunner } from '../../../runtime/tools/commands.ts';

export interface AppliedPlan {
  results: FixResult[];
  /** The command lines run, or planned on a dry run. */
  commands: string[];
}

/** Writes the plan's edits, then runs its commands in order; a dry run does neither. */
export async function applyPlan(
  root: string,
  plan: FixPlan,
  options: { dryRun: boolean; runner: CommandRunner },
): Promise<AppliedPlan> {
  const commands = plan.commands.map(commandLine);
  if (options.dryRun) return { results: plan.results, commands };
  await Promise.all(plan.edits.map((edit) => write(join(root, edit.path), edit.content)));
  const outcomes = await runCommands(root, plan.commands, options.runner);
  return { results: settleCommands(plan.results, outcomes), commands };
}

async function write(path: string, content: string) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, content);
}
