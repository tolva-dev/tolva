import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { CheckReport } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { codeIdentity } from '../../../runtime/cli/code-identity.ts';
import { writeFileAtomic } from '../../../runtime/storage/atomic.ts';
import { toolCacheDir } from '../../../runtime/tools/cache.ts';
import type { MeasureOptions } from './measure.ts';
import { recordedTools, sameToolStates, type ToolState } from './recorded-tools.ts';

export type MeasureBase = (options: MeasureOptions) => Promise<CheckReport>;

const storedTtlMs = 60 * 60_000;

interface Entry {
  writtenAt: number;
  tools: ToolState[];
  report: CheckReport;
}

/**
 * The base report kept on disk for an hour, so another process checking the same base reuses it:
 * keyed by the in-process key and the code tolva runs, and used only while every tool it asked
 * about still can (or still cannot) run. Not kept when a plugin's code is outside the key, or a tool
 * run or provider failed; an hour at most, and less for a tool whose outputs expire sooner.
 */
export async function storedBaseReport(
  key: string,
  options: MeasureOptions,
  measure: MeasureBase,
  now: number,
): Promise<CheckReport> {
  const path = await entryPath(key, options.context);
  if (!path) return measure(options);
  const kept = await readEntry(path);
  if (kept && fresh(kept, now) && (await sameToolStates(options.tools, kept.tools)))
    return kept.report;
  const recorded = recordedTools(options.tools);
  const report = await measure({ ...options, tools: recorded.tools });
  if (recorded.failed() || hasFailures(report)) return report;
  const entry: Entry = { writtenAt: now, tools: recorded.states(), report };
  await writeFileAtomic(path, JSON.stringify(entry)).catch(() => undefined);
  return report;
}

/** Where base reports are kept: beside the tool outputs, under the same size and age budget. */
function baseReportsDir(env: Record<string, string | undefined>, home: string): string {
  return join(toolCacheDir(env, home), '.base-reports');
}

/**
 * Plugins are part of the key only by the config naming them: owner plugins and repository plugins
 * resolved from the machine can change on disk, so then nothing is kept.
 */
export function pluginsPinned({ config }: Pick<CommandContext, 'config'>): boolean {
  const repository = config.repo?.plugins ?? [];
  const pinned = (specifier: string) => specifier.startsWith('.') && !!config.repoRevision;
  return (config.owner?.plugins ?? []).length === 0 && repository.every(pinned);
}

async function entryPath(key: string, context: CommandContext): Promise<string | undefined> {
  if (!pluginsPinned(context)) return undefined;
  if (!context.env.XDG_CACHE_HOME && !context.home) return undefined;
  const name = digest([key, await codeIdentity()]);
  return join(baseReportsDir(context.env, context.home), `${name}.json`);
}

async function readEntry(path: string): Promise<Entry | undefined> {
  const text = await readFile(path, 'utf8').catch(() => undefined);
  try {
    return text === undefined ? undefined : (JSON.parse(text) as Entry);
  } catch {
    return undefined;
  }
}

function fresh({ writtenAt, tools }: Entry, now: number): boolean {
  const ttl = Math.min(storedTtlMs, ...tools.map(({ tool }) => tool.cacheTtlMs ?? Infinity));
  return writtenAt <= now && now - writtenAt < ttl;
}

/** A provider that threw, or a module whose every provider did (`withFailures` in core). */
function hasFailures({ modules }: CheckReport): boolean {
  const reasons = modules.flatMap((each) => [
    each.reason ?? '',
    ...(each.skippedProviders ?? []).map((provider) => provider.reason),
  ]);
  return reasons.some((reason) => /(^|\s)failed: /.test(reason));
}

function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}
