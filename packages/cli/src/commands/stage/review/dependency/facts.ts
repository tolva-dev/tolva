import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type {
  DependencyUpdate,
  DependencyUpdateReader,
  ModelFinding,
  UpstreamSummary,
  UpstreamTools,
} from '@tolva/core';
import { gitOrUndefined } from '../../../../runtime/git/git.ts';

const run = promisify(execFile);
const maxDiff = 120_000;

export interface DependencyFacts {
  update: DependencyUpdate;
  upstreamDiff: string;
  notes: string[];
  usage: string[];
  findings: ModelFinding[];
}

export type Runner = (command: string, args: string[]) => Promise<string>;

export const defaultRunner: Runner = async (command, args) =>
  (await run(command, args, { maxBuffer: 64 * 1024 * 1024, timeout: 120_000 })).stdout;

/** Where usage is searched: the head of the repository, skipping files that only list versions. */
export interface UsageScope {
  root: string;
  head: string;
  /** Every reader's `ignore` globs, so no manifest counts as usage of any dependency. */
  ignore: readonly string[];
}

/** Where the repository uses the dependency, and what its reader found upstream. */
export async function gatherFacts(
  update: DependencyUpdate,
  reader: DependencyUpdateReader,
  scope: UsageScope,
  tools: UpstreamTools,
): Promise<DependencyFacts> {
  const usage = await usageOf(reader.references(update.name), scope);
  const { diff, notes, findings } = await reader.upstream(update, tools);
  return { update, usage, upstreamDiff: truncate(diff), notes, findings };
}

export function upstreamSummary({
  update,
  upstreamDiff,
  notes,
  usage,
}: DependencyFacts): UpstreamSummary {
  const { name, ecosystem, from, to } = update;
  const diffLines = upstreamDiff.split('\n').length;
  return { name, ecosystem, from, to, notes, references: usage.length, diffLines };
}

async function usageOf(references: string[], { root, head, ignore }: UsageScope) {
  const needles = references.flatMap((needle) => ['-e', needle]);
  const skipped = [':!*lock*', ...ignore.map((glob) => `:!${glob}`)];
  const args = ['grep', '-n', '-F', ...needles, head, '--', ...skipped];
  const output = (await gitOrUndefined(root, args)) ?? '';
  return output
    .split('\n')
    .filter(Boolean)
    .slice(0, 50)
    .map((line) => line.replace(`${head}:`, ''));
}

function truncate(text: string): string {
  return text.length <= maxDiff ? text : `${text.slice(0, maxDiff)}\n... (diff truncated)`;
}
