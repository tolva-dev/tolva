import { createHash } from 'node:crypto';
import type { CheckReport, Module } from '@tolva/core';
import { gitTree } from '../../../runtime/git/tree.ts';
import { fetchAllowed } from '../../../runtime/tools/local.ts';
import type { BundledTools } from '../../../runtime/measure/bundled-tools.ts';
import type { MeasureOptions } from './measure.ts';
import { storedBaseReport, type MeasureBase } from './base-store.ts';

/** What else the base measurement reads, such as the benchmark baseline the head carries. */
export type BaseInputs = unknown;

const ttlMs = 10 * 60_000;
const maxEntries = 16;
const reports = new Map<string, { at: number; report: Promise<CheckReport> }>();

/**
 * The base report measured once per process for every check of the same base: same tree, the
 * same modules, config (with the revision repository plugins load from), history, weights,
 * selection, and tool environment. Entries last ten minutes, so a tool installed meanwhile counts;
 * a base whose tree cannot be named is measured every time. A miss reads the report other processes
 * stored (`storedBaseReport`) before measuring.
 */
export async function cachedBaseReport(
  where: { root: string; revision: string; inputs?: BaseInputs },
  options: MeasureOptions,
  measure: MeasureBase,
  now: number = Date.now(),
): Promise<CheckReport> {
  const key = await baseKey(where, options).catch(() => undefined);
  if (key === undefined) return measure(options);
  const known = reports.get(key);
  if (known && now - known.at < ttlMs) return known.report;
  const report = storedBaseReport(key, options, measure, now);
  remember(key, { at: now, report });
  report.catch(() => reports.delete(key));
  return report;
}

/** What a measurement bundle adds to the base key: the runs it carries, and whether it is trusted. */
export async function bundleIdentity(bundled: BundledTools | undefined): Promise<unknown> {
  const bundle = await bundled?.bundle;
  return bundle ? { manifest: bundle.manifest, trusted: bundled?.trusted } : null;
}

async function baseKey(
  { root, revision, inputs }: { root: string; revision: string; inputs?: BaseInputs },
  options: MeasureOptions,
): Promise<string> {
  const { modules, context, history, records = [], packageRecords = [], weights } = options;
  const { select = [] } = options;
  const tree = await gitTree(root, revision).hash();
  const tools = [context.env.PATH ?? '', fetchAllowed(context)];
  const histories = [[...history], records, packageRecords];
  const parts = [root, tree, modules.map(moduleId), context.config, ...histories];
  return digest([...parts, weights, select, tools, inputs ?? null]);
}

/**
 * A module by what it declares. Its code is fixed for the process: a plugin is imported once per
 * path, and a repository plugin comes from the config's revision, which is part of the key.
 */
function moduleId({ id, providers, rules, requires }: Module): unknown {
  return [id, providers.map((each) => each.id), rules.map((each) => each.id), requires ?? null];
}

function digest(value: unknown): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

function remember(key: string, entry: { at: number; report: Promise<CheckReport> }): void {
  reports.delete(key);
  if (reports.size >= maxEntries) reports.delete(reports.keys().next().value ?? '');
  reports.set(key, entry);
}
